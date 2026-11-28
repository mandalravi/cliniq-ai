/**
 * Firestore Governance, RBAC Approval Workflow, Immutable Audit Trail & Report Pull Service.
 *
 * Feature Overview:
 * Implements all persistent Firebase Firestore operations for ClinIQ AI's multi-tier
 * workspace governance:
 *   - **Super Admin Bootstrap & New-User Registration**: Automatically provisions the
 *     bootstrapped Super Admin (`super.admin@cliniq.trial`) in both `/workspace_users/{uid}`
 *     and `/admins/{uid}`; registers all other Google sign-ins in `pending` status
 *     awaiting Admin or Super Admin approval.
 *   - **Admin & Super Admin Approval Controls**: Approving, rejecting, suspending, and
 *     reactivating users, plus Super Admin-only promotion/demotion (`reviewer` <-> `admin`
 *     <-> `super_admin`) synced with `/admins/{uid}`.
 *   - **Pre-Approved Email Invites**: Allowing Admins (`reviewer`) and Super Admins
 *     (`reviewer` or `admin`) to pre-register expected clinical team members.
 *   - **Immutable Append-Only Audit Trail**: Writing tamper-proof `audit_logs` records
 *     for sign-ins, access requests, approvals, role changes, analysis runs, finding
 *     reviews, and report pulls.
 *   - **Pullable Governance Reports**: Generating formula-safe CSV and structured JSON
 *     downloads for User Access Rosters, Audit Trails, and Persisted Run Snapshots while
 *     automatically logging a `REPORT_PULLED` entry on every export.
 *
 * Use Cases:
 * 1. Workspace Access Gate: Keeping unapproved users safely on the Pending Approval screen
 *    and unlocking the app in real time the instant an Admin clicks Approve.
 * 2. Regulatory Auditability: Providing a complete, pullable chronological record of who
 *    approved whom, what role changed, what runs executed, and who pulled which report.
 */

import type { User } from 'firebase/auth';
import {
  collection,
  deleteDoc,
  doc,
  getDoc,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  type Unsubscribe,
  updateDoc,
  where,
} from 'firebase/firestore';
import type { AnalysisRun, RunKpis } from '../../server/types/clinicalTypes';
import { APP_CONFIG } from '../config/appConfig';
import {
  type AccessInviteDoc,
  ApprovalStatus,
  type AuditActionType,
  type AuditLogDoc,
  type AuditTargetType,
  type RunSnapshotDoc,
  WorkspaceRole,
  type WorkspaceUserDoc,
} from '../types/governanceTypes';
import { logFunctionCall } from '../utils/logger';
import { db, handleFirestoreError, OperationType } from './firebaseApp';

/**
 * Sanitizes a free-text field to enforce `firebase-blueprint.json` `maxLength` bounds.
 *
 * @param value - Raw user input string.
 * @param maxLen - Blueprint maximum character length.
 * @returns Trimmed, length-bounded string.
 */
function clampString(value: string, maxLen: number): string {
  return value.trim().slice(0, maxLen);
}

/**
 * Generates a Firestore-safe document ID matching `^[a-zA-Z0-9_\-]+$`.
 *
 * @param prefix - Short uppercase prefix such as `LOG` or `INV`.
 * @returns Safe alphanumeric-hyphen ID.
 */
function makeSafeDocId(prefix: string): string {
  const rand = Math.random().toString(36).slice(2, 10).toUpperCase();
  return `${prefix}-${Date.now().toString(36).toUpperCase()}-${rand}`;
}

/**
 * Converts a Firestore `Timestamp` or unknown timestamp field into an ISO string.
 *
 * @param value - Firestore timestamp field.
 * @returns ISO 8601 date-time string.
 */
function toIsoString(value: unknown): string {
  if (value instanceof Timestamp) {
    return value.toDate().toISOString();
  }
  if (typeof value === 'string') {
    return value;
  }
  return new Date().toISOString();
}

/**
 * Escapes a value for formula-safe CSV export (prevents spreadsheet formula injection).
 *
 * @param val - Raw cell value.
 * @returns RFC-4180 safely quoted CSV cell string.
 */
function escapeCsvCell(val: string | number | null | undefined): string {
  let str = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Triggers a client-side file download from text content.
 *
 * @param filename - Target filename with extension.
 * @param content - UTF-8 text payload.
 * @param mimeType - MIME type string.
 */
function triggerBrowserDownload(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Parses a Firestore `workspace_users` document into a typed `WorkspaceUserDoc`.
 *
 * @param data - Raw Firestore document data.
 * @returns Typed `WorkspaceUserDoc`.
 */
function parseWorkspaceUser(data: Record<string, unknown>): WorkspaceUserDoc {
  return {
    uid: String(data.uid ?? ''),
    email: String(data.email ?? ''),
    displayName: String(data.displayName ?? ''),
    department: String(data.department ?? ''),
    requestReason: String(data.requestReason ?? ''),
    role: (data.role as WorkspaceRole) ?? WorkspaceRole.Reviewer,
    status: (data.status as ApprovalStatus) ?? ApprovalStatus.Pending,
    approvedByUid: String(data.approvedByUid ?? ''),
    approvedByEmail: String(data.approvedByEmail ?? ''),
    decisionNote: String(data.decisionNote ?? ''),
    createdAtIso: toIsoString(data.createdAt),
    updatedAtIso: toIsoString(data.updatedAt),
  };
}

/**
 * Appends an immutable audit trail entry to `/audit_logs/{logId}` with server timestamps.
 *
 * @param params - Actor, action, target, and summary metadata.
 */
export async function recordAuditEvent(params: {
  action: AuditActionType;
  actorUid: string;
  actorEmail: string;
  actorRole: 'super_admin' | 'admin' | 'reviewer' | 'pending';
  targetType: AuditTargetType;
  targetId: string;
  targetLabel: string;
  summary: string;
  metadataText?: string;
}): Promise<void> {
  const logId = makeSafeDocId('LOG');
  const path = `audit_logs/${logId}`;
  logFunctionCall('governanceService.recordAuditEvent', {
    action: params.action,
    actorEmail: params.actorEmail,
    targetId: params.targetId,
  });

  try {
    await setDoc(doc(db, 'audit_logs', logId), {
      logId,
      action: params.action,
      actorUid: clampString(params.actorUid, 128),
      actorEmail: clampString(params.actorEmail.toLowerCase(), 254),
      actorRole: params.actorRole,
      targetType: params.targetType,
      targetId: clampString(params.targetId, 128) || 'system',
      targetLabel: clampString(params.targetLabel, 200) || 'System Event',
      summary: clampString(params.summary, 500) || params.action,
      metadataText: clampString(params.metadataText ?? '', 1000),
      createdAt: serverTimestamp(),
    });
  } catch (error: unknown) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }
}

/**
 * Ensures a signed-in Firebase user has a `/workspace_users/{uid}` document.
 * Automatically bootstraps the designated Super Admin email into both `workspace_users`
 * and `admins`; all other users start in `pending` status awaiting Admin approval.
 *
 * @param firebaseUser - Authenticated Firebase Auth `User`.
 * @returns Initialized or existing `WorkspaceUserDoc`.
 */
export async function ensureWorkspaceUserProfile(
  firebaseUser: User,
): Promise<WorkspaceUserDoc> {
  const uid = firebaseUser.uid;
  const email = (firebaseUser.email ?? '').toLowerCase();
  const displayName = clampString(
    firebaseUser.displayName || email.split('@')[0] || 'Clinical Reviewer',
    120,
  );
  const isBootstrapSuper =
    email === APP_CONFIG.governance.bootstrapSuperAdminEmail.toLowerCase();
  const userPath = `workspace_users/${uid}`;

  logFunctionCall('governanceService.ensureWorkspaceUserProfile', {
    uid,
    email,
    isBootstrapSuper,
  });

  let existingSnap;
  try {
    existingSnap = await getDoc(doc(db, 'workspace_users', uid));
  } catch (error: unknown) {
    handleFirestoreError(error, OperationType.GET, userPath);
  }

  if (existingSnap.exists()) {
    const profile = parseWorkspaceUser(existingSnap.data());
    if (isBootstrapSuper) {
      // Ensure `/admins/{uid}` grant document exists for bootstrapped Super Admin
      const adminPath = `admins/${uid}`;
      try {
        const adminSnap = await getDoc(doc(db, 'admins', uid));
        if (!adminSnap.exists()) {
          await setDoc(doc(db, 'admins', uid), {
            uid,
            email,
            role: WorkspaceRole.SuperAdmin,
            grantedByUid: uid,
            grantedByEmail: email,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error: unknown) {
        handleFirestoreError(error, OperationType.WRITE, adminPath);
      }
    }

    // Best-effort sign-in audit entry
    try {
      await recordAuditEvent({
        action: 'USER_SIGN_IN',
        actorUid: uid,
        actorEmail: email,
        actorRole:
          profile.status === ApprovalStatus.Approved ? profile.role : 'pending',
        targetType: 'session',
        targetId: uid,
        targetLabel: email,
        summary: `${displayName} signed into ClinIQ AI (${profile.role} / ${profile.status}).`,
        metadataText: `department=${profile.department || 'Unassigned'}`,
      });
    } catch {
      // Non-blocking audit log on sign-in
    }

    return profile;
  }

  const initialRole = isBootstrapSuper
    ? WorkspaceRole.SuperAdmin
    : WorkspaceRole.Reviewer;
  const initialStatus = isBootstrapSuper
    ? ApprovalStatus.Approved
    : ApprovalStatus.Pending;

  try {
    await setDoc(doc(db, 'workspace_users', uid), {
      uid,
      email,
      displayName,
      department: isBootstrapSuper ? 'Clinical Quality Governance' : '',
      requestReason: isBootstrapSuper
        ? 'Bootstrapped Workspace Super Admin'
        : '',
      role: initialRole,
      status: initialStatus,
      approvedByUid: isBootstrapSuper ? uid : '',
      approvedByEmail: isBootstrapSuper ? email : '',
      decisionNote: isBootstrapSuper ? 'Initial Super Admin bootstrap' : '',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error: unknown) {
    handleFirestoreError(error, OperationType.CREATE, userPath);
  }

  if (isBootstrapSuper) {
    const adminPath = `admins/${uid}`;
    try {
      await setDoc(doc(db, 'admins', uid), {
        uid,
        email,
        role: WorkspaceRole.SuperAdmin,
        grantedByUid: uid,
        grantedByEmail: email,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } catch (error: unknown) {
      handleFirestoreError(error, OperationType.CREATE, adminPath);
    }
  }

  await recordAuditEvent({
    action: isBootstrapSuper ? 'USER_SIGN_IN' : 'ACCESS_REQUESTED',
    actorUid: uid,
    actorEmail: email,
    actorRole: isBootstrapSuper ? 'super_admin' : 'pending',
    targetType: 'user',
    targetId: uid,
    targetLabel: email,
    summary: isBootstrapSuper
      ? `Bootstrapped Super Admin workspace account for ${email}.`
      : `New workspace access request created by ${email} awaiting Admin approval.`,
    metadataText: `initialRole=${initialRole}; initialStatus=${initialStatus}`,
  });

  return {
    uid,
    email,
    displayName,
    department: isBootstrapSuper ? 'Clinical Quality Governance' : '',
    requestReason: isBootstrapSuper ? 'Bootstrapped Workspace Super Admin' : '',
    role: initialRole,
    status: initialStatus,
    approvedByUid: isBootstrapSuper ? uid : '',
    approvedByEmail: isBootstrapSuper ? email : '',
    decisionNote: isBootstrapSuper ? 'Initial Super Admin bootstrap' : '',
    createdAtIso: new Date().toISOString(),
    updatedAtIso: new Date().toISOString(),
  };
}

/**
 * Updates a pending or rejected user's access request details (display name, department,
 * justification) and resets status to `pending` for Admin review.
 *
 * @param user - Current user profile.
 * @param updates - Updated display name, department, and request justification.
 */
export async function submitAccessRequestDetails(
  user: WorkspaceUserDoc,
  updates: { displayName: string; department: string; requestReason: string },
): Promise<void> {
  const path = `workspace_users/${user.uid}`;
  logFunctionCall('governanceService.submitAccessRequestDetails', {
    uid: user.uid,
    department: updates.department,
  });

  try {
    await updateDoc(doc(db, 'workspace_users', user.uid), {
      displayName: clampString(updates.displayName || user.displayName, 120),
      department: clampString(updates.department, 120),
      requestReason: clampString(updates.requestReason, 500),
      status: ApprovalStatus.Pending,
      updatedAt: serverTimestamp(),
    });
  } catch (error: unknown) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await recordAuditEvent({
    action: 'ACCESS_REQUESTED',
    actorUid: user.uid,
    actorEmail: user.email,
    actorRole: 'pending',
    targetType: 'user',
    targetId: user.uid,
    targetLabel: user.email,
    summary: `${user.email} submitted access justification for ${clampString(updates.department, 120) || 'Clinical QA'}.`,
    metadataText: clampString(updates.requestReason, 400),
  });
}

/**
 * Subscribes in real time to the currently authenticated user's `workspace_users/{uid}` doc
 * so approval by an Admin immediately unlocks the workspace without refreshing.
 *
 * @param uid - Firebase Auth UID.
 * @param onUpdate - Callback receiving updated `WorkspaceUserDoc`.
 * @param onError - Error callback.
 * @returns Unsubscribe function.
 */
export function subscribeToCurrentUserProfile(
  uid: string,
  onUpdate: (profile: WorkspaceUserDoc | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = `workspace_users/${uid}`;
  logFunctionCall('governanceService.subscribeToCurrentUserProfile', { uid });

  return onSnapshot(
    doc(db, 'workspace_users', uid),
    (snap) => {
      onUpdate(snap.exists() ? parseWorkspaceUser(snap.data()) : null);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.GET, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    },
  );
}

/**
 * Subscribes to the full `/workspace_users` roster (Admin & Super Admin only).
 *
 * @param onUpdate - Callback receiving sorted user list.
 * @param onError - Optional error callback.
 * @returns Unsubscribe function.
 */
export function subscribeToWorkspaceUsers(
  onUpdate: (users: WorkspaceUserDoc[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'workspace_users';
  logFunctionCall('governanceService.subscribeToWorkspaceUsers', {});
  const q = query(collection(db, path), orderBy('updatedAt', 'desc'), limit(200));

  return onSnapshot(
    q,
    (snapshot) => {
      const users = snapshot.docs.map((d) => parseWorkspaceUser(d.data()));
      onUpdate(users);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    },
  );
}

/**
 * Subscribes to pre-approved email invitations in `/access_invites` (Admin & Super Admin only).
 *
 * @param onUpdate - Callback receiving invites list.
 * @param onError - Optional error callback.
 * @returns Unsubscribe function.
 */
export function subscribeToAccessInvites(
  onUpdate: (invites: AccessInviteDoc[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'access_invites';
  logFunctionCall('governanceService.subscribeToAccessInvites', {});
  const q = query(collection(db, path), orderBy('createdAt', 'desc'), limit(100));

  return onSnapshot(
    q,
    (snapshot) => {
      const invites: AccessInviteDoc[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          inviteId: String(data.inviteId ?? d.id),
          email: String(data.email ?? ''),
          assignedRole: data.assignedRole === 'admin' ? 'admin' : 'reviewer',
          department: String(data.department ?? ''),
          note: String(data.note ?? ''),
          status:
            data.status === 'claimed'
              ? 'claimed'
              : data.status === 'revoked'
                ? 'revoked'
                : 'active',
          createdByUid: String(data.createdByUid ?? ''),
          createdByEmail: String(data.createdByEmail ?? ''),
          createdAtIso: toIsoString(data.createdAt),
          updatedAtIso: toIsoString(data.updatedAt),
        };
      });
      onUpdate(invites);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    },
  );
}

/**
 * Subscribes to immutable `/audit_logs` records (Admins see all; Reviewers see their own).
 *
 * @param currentUser - Authenticated workspace user profile.
 * @param onUpdate - Callback receiving audit logs sorted newest-first.
 * @param onError - Optional error callback.
 * @returns Unsubscribe function.
 */
export function subscribeToAuditLogs(
  currentUser: WorkspaceUserDoc,
  onUpdate: (logs: AuditLogDoc[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'audit_logs';
  const isElevated =
    currentUser.role === WorkspaceRole.SuperAdmin ||
    currentUser.role === WorkspaceRole.Admin;
  logFunctionCall('governanceService.subscribeToAuditLogs', {
    uid: currentUser.uid,
    isElevated,
  });

  const q = isElevated
    ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(250))
    : query(
        collection(db, path),
        where('actorUid', '==', currentUser.uid),
        orderBy('createdAt', 'desc'),
        limit(150),
      );

  return onSnapshot(
    q,
    (snapshot) => {
      const logs: AuditLogDoc[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          logId: String(data.logId ?? d.id),
          action: data.action as AuditActionType,
          actorUid: String(data.actorUid ?? ''),
          actorEmail: String(data.actorEmail ?? ''),
          actorRole:
            (data.actorRole as AuditLogDoc['actorRole']) ?? 'reviewer',
          targetType: (data.targetType as AuditTargetType) ?? 'session',
          targetId: String(data.targetId ?? ''),
          targetLabel: String(data.targetLabel ?? ''),
          summary: String(data.summary ?? ''),
          metadataText: String(data.metadataText ?? ''),
          createdAtIso: toIsoString(data.createdAt),
        };
      });
      onUpdate(logs);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    },
  );
}

/**
 * Subscribes to persisted clinical run snapshots in `/run_snapshots`.
 *
 * @param currentUser - Authenticated workspace user profile.
 * @param onUpdate - Callback receiving persisted run snapshots newest-first.
 * @param onError - Optional error callback.
 * @returns Unsubscribe function.
 */
export function subscribeToRunSnapshots(
  currentUser: WorkspaceUserDoc,
  onUpdate: (runs: RunSnapshotDoc[]) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const path = 'run_snapshots';
  const isElevated =
    currentUser.role === WorkspaceRole.SuperAdmin ||
    currentUser.role === WorkspaceRole.Admin;
  logFunctionCall('governanceService.subscribeToRunSnapshots', {
    uid: currentUser.uid,
    isElevated,
  });

  const q = isElevated
    ? query(collection(db, path), orderBy('createdAt', 'desc'), limit(100))
    : query(
        collection(db, path),
        where('createdByUid', '==', currentUser.uid),
        orderBy('createdAt', 'desc'),
        limit(100),
      );

  return onSnapshot(
    q,
    (snapshot) => {
      const runs: RunSnapshotDoc[] = snapshot.docs.map((d) => {
        const data = d.data();
        return {
          runId: String(data.runId ?? d.id),
          sourceLabel: String(data.sourceLabel ?? ''),
          createdByUid: String(data.createdByUid ?? ''),
          createdByEmail: String(data.createdByEmail ?? ''),
          subjectsCount: Number(data.subjectsCount ?? 0),
          labsCount: Number(data.labsCount ?? 0),
          adverseEventsCount: Number(data.adverseEventsCount ?? 0),
          potentialFlags: Number(data.potentialFlags ?? 0),
          highPriority: Number(data.highPriority ?? 0),
          mediumPriority: Number(data.mediumPriority ?? 0),
          lowPriority: Number(data.lowPriority ?? 0),
          reviewedCount: Number(data.reviewedCount ?? 0),
          confirmedCount: Number(data.confirmedCount ?? 0),
          dismissedCount: Number(data.dismissedCount ?? 0),
          needsFollowUpCount: Number(data.needsFollowUpCount ?? 0),
          executiveOverview: String(data.executiveOverview ?? ''),
          status: data.status === 'archived' ? 'archived' : 'completed',
          createdAtIso: toIsoString(data.createdAt),
          updatedAtIso: toIsoString(data.updatedAt),
        };
      });
      onUpdate(runs);
    },
    (error) => {
      try {
        handleFirestoreError(error, OperationType.LIST, path);
      } catch (wrapped) {
        if (onError && wrapped instanceof Error) {
          onError(wrapped);
        }
      }
    },
  );
}

/**
 * Approves, rejects, suspends, reactivates, or updates the RBAC role of a workspace user.
 * Enforces Super Admin privileges for role changes and keeps `/admins/{uid}` synchronized.
 *
 * @param actor - Acting Admin or Super Admin profile.
 * @param target - Target user profile being governed.
 * @param nextStatus - Desired `ApprovalStatus`.
 * @param nextRole - Desired `WorkspaceRole` (only Super Admins may change roles).
 * @param decisionNote - Governance justification note.
 * @param matchingInviteId - Optional active invite ID to mark as `claimed`.
 */
export async function applyUserGovernanceDecision(params: {
  actor: WorkspaceUserDoc;
  target: WorkspaceUserDoc;
  nextStatus: ApprovalStatus;
  nextRole: WorkspaceRole;
  decisionNote: string;
  matchingInviteId?: string;
}): Promise<void> {
  const { actor, target, nextStatus, nextRole, decisionNote, matchingInviteId } =
    params;
  const isSuper = actor.role === WorkspaceRole.SuperAdmin;
  const roleChanged = nextRole !== target.role;
  const userPath = `workspace_users/${target.uid}`;

  logFunctionCall('governanceService.applyUserGovernanceDecision', {
    actorEmail: actor.email,
    targetEmail: target.email,
    nextStatus,
    nextRole,
  });

  if (roleChanged && !isSuper) {
    throw new Error('Only a Super Admin can promote or demote user roles.');
  }

  const note = clampString(decisionNote, 500);
  const updatePayload: Record<string, unknown> = {
    status: nextStatus,
    approvedByUid: actor.uid,
    approvedByEmail: actor.email,
    decisionNote: note,
    updatedAt: serverTimestamp(),
  };

  if (isSuper) {
    updatePayload.role = nextRole;
  }

  try {
    await updateDoc(doc(db, 'workspace_users', target.uid), updatePayload);
  } catch (error: unknown) {
    handleFirestoreError(error, OperationType.UPDATE, userPath);
  }

  // Synchronize `/admins/{uid}` privilege registry when a Super Admin changes roles or suspends
  if (isSuper) {
    const adminPath = `admins/${target.uid}`;
    const shouldHaveAdminGrant =
      nextStatus === ApprovalStatus.Approved &&
      (nextRole === WorkspaceRole.Admin ||
        nextRole === WorkspaceRole.SuperAdmin);

    if (shouldHaveAdminGrant) {
      try {
        const existingGrant = await getDoc(doc(db, 'admins', target.uid));
        if (existingGrant.exists()) {
          await updateDoc(doc(db, 'admins', target.uid), {
            role: nextRole,
            grantedByUid: actor.uid,
            grantedByEmail: actor.email,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'admins', target.uid), {
            uid: target.uid,
            email: target.email,
            role: nextRole,
            grantedByUid: actor.uid,
            grantedByEmail: actor.email,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (error: unknown) {
        handleFirestoreError(error, OperationType.WRITE, adminPath);
      }
    } else if (target.uid !== actor.uid) {
      try {
        const existingGrant = await getDoc(doc(db, 'admins', target.uid));
        if (existingGrant.exists()) {
          await deleteDoc(doc(db, 'admins', target.uid));
        }
      } catch (error: unknown) {
        handleFirestoreError(error, OperationType.DELETE, adminPath);
      }
    }
  }

  // Mark matching pre-approved invite claimed if approved
  if (matchingInviteId && nextStatus === ApprovalStatus.Approved) {
    const invitePath = `access_invites/${matchingInviteId}`;
    try {
      await updateDoc(doc(db, 'access_invites', matchingInviteId), {
        status: 'claimed',
        updatedAt: serverTimestamp(),
      });
    } catch (error: unknown) {
      handleFirestoreError(error, OperationType.UPDATE, invitePath);
    }
  }

  let action: AuditActionType = 'USER_APPROVED';
  if (roleChanged && nextStatus === target.status) {
    action = 'ROLE_CHANGED';
  } else if (nextStatus === ApprovalStatus.Rejected) {
    action = 'USER_REJECTED';
  } else if (nextStatus === ApprovalStatus.Suspended) {
    action = 'USER_SUSPENDED';
  } else if (
    nextStatus === ApprovalStatus.Approved &&
    target.status === ApprovalStatus.Suspended
  ) {
    action = 'USER_REACTIVATED';
  }

  await recordAuditEvent({
    action,
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    targetType: 'user',
    targetId: target.uid,
    targetLabel: target.email,
    summary: `${actor.email} set ${target.email} to status=${nextStatus}, role=${nextRole}.`,
    metadataText: note || `previousStatus=${target.status}; previousRole=${target.role}`,
  });
}

/**
 * Creates a pre-authorized email invitation record in `/access_invites/{inviteId}`.
 *
 * @param actor - Acting Admin or Super Admin.
 * @param payload - Invited email, role, department, and onboarding note.
 */
export async function createAccessInvite(
  actor: WorkspaceUserDoc,
  payload: {
    email: string;
    assignedRole: 'reviewer' | 'admin';
    department: string;
    note: string;
  },
): Promise<void> {
  const normalizedEmail = clampString(payload.email.toLowerCase(), 254);
  if (!normalizedEmail.includes('@')) {
    throw new Error('Please enter a valid work email address.');
  }
  if (
    payload.assignedRole === 'admin' &&
    actor.role !== WorkspaceRole.SuperAdmin
  ) {
    throw new Error('Only Super Admins can create Admin invitations.');
  }

  const inviteId = makeSafeDocId('INV');
  const path = `access_invites/${inviteId}`;
  logFunctionCall('governanceService.createAccessInvite', {
    inviteId,
    email: normalizedEmail,
    assignedRole: payload.assignedRole,
  });

  try {
    await setDoc(doc(db, 'access_invites', inviteId), {
      inviteId,
      email: normalizedEmail,
      assignedRole: payload.assignedRole,
      department: clampString(payload.department, 120),
      note: clampString(payload.note, 500),
      status: 'active',
      createdByUid: actor.uid,
      createdByEmail: actor.email,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error: unknown) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  await recordAuditEvent({
    action: 'INVITE_CREATED',
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    targetType: 'invite',
    targetId: inviteId,
    targetLabel: normalizedEmail,
    summary: `${actor.email} created pre-approved ${payload.assignedRole} invite for ${normalizedEmail}.`,
    metadataText: clampString(payload.note || payload.department, 400),
  });
}

/**
 * Revokes an active workspace invitation and records an immutable audit event.
 *
 * @param actor - Acting Admin or Super Admin.
 * @param invite - Active invite document to revoke.
 */
export async function revokeAccessInvite(
  actor: WorkspaceUserDoc,
  invite: AccessInviteDoc,
): Promise<void> {
  const path = `access_invites/${invite.inviteId}`;
  logFunctionCall('governanceService.revokeAccessInvite', {
    inviteId: invite.inviteId,
    email: invite.email,
  });

  try {
    await updateDoc(doc(db, 'access_invites', invite.inviteId), {
      status: 'revoked',
      updatedAt: serverTimestamp(),
    });
  } catch (error: unknown) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await recordAuditEvent({
    action: 'INVITE_REVOKED',
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    targetType: 'invite',
    targetId: invite.inviteId,
    targetLabel: invite.email,
    summary: `${actor.email} revoked workspace invitation for ${invite.email}.`,
    metadataText: `assignedRole=${invite.assignedRole}`,
  });
}

/**
 * Persists a newly completed ClinIQ AI analysis run snapshot to `/run_snapshots/{runId}`
 * and appends an `ANALYSIS_RUN_COMPLETED` audit trail event.
 *
 * @param actor - Authenticated approved user who ran the analysis.
 * @param run - Completed `AnalysisRun` from Express backend.
 */
export async function persistRunSnapshot(
  actor: WorkspaceUserDoc,
  run: AnalysisRun,
): Promise<void> {
  const path = `run_snapshots/${run.run_id}`;
  logFunctionCall('governanceService.persistRunSnapshot', {
    runId: run.run_id,
    flags: run.kpis.potential_flags,
  });

  try {
    await setDoc(doc(db, 'run_snapshots', run.run_id), {
      runId: clampString(run.run_id, 128),
      sourceLabel: clampString(run.source_label, 200),
      createdByUid: actor.uid,
      createdByEmail: actor.email,
      subjectsCount: run.dataset_counts.subjects,
      labsCount: run.dataset_counts.labs,
      adverseEventsCount: run.dataset_counts.adverse_events,
      potentialFlags: run.kpis.potential_flags,
      highPriority: run.kpis.high_priority,
      mediumPriority: run.kpis.medium_priority,
      lowPriority: run.kpis.low_priority,
      reviewedCount: run.kpis.reviewed_count,
      confirmedCount: run.kpis.confirmed_count,
      dismissedCount: run.kpis.dismissed_count,
      needsFollowUpCount: run.kpis.needs_follow_up_count,
      executiveOverview: clampString(
        run.executive_summary?.overview ?? '',
        2000,
      ),
      status: 'completed',
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    });
  } catch (error: unknown) {
    handleFirestoreError(error, OperationType.CREATE, path);
  }

  await recordAuditEvent({
    action: 'ANALYSIS_RUN_COMPLETED',
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    targetType: 'run',
    targetId: run.run_id,
    targetLabel: run.source_label,
    summary: `Completed quality run ${run.run_id}: ${run.kpis.potential_flags} flags (${run.kpis.high_priority} High).`,
    metadataText: `subjects=${run.dataset_counts.subjects}; labs=${run.dataset_counts.labs}; aes=${run.dataset_counts.adverse_events}`,
  });
}

/**
 * Updates persisted review tallies on `/run_snapshots/{runId}` when a finding is reviewed
 * and appends a `FINDING_REVIEWED` entry to `/audit_logs`.
 *
 * @param actor - Acting reviewer/admin.
 * @param runId - Analysis run ID.
 * @param findingId - Reviewed finding ID.
 * @param subjectId - Subject ID associated with the finding.
 * @param decision - Recorded clinical review decision.
 * @param note - Reviewer justification note.
 * @param kpis - Updated run KPI tallies.
 */
export async function syncFindingReviewToFirestore(params: {
  actor: WorkspaceUserDoc;
  runId: string;
  findingId: string;
  subjectId: string;
  decision: string;
  note: string;
  kpis: RunKpis;
}): Promise<void> {
  const { actor, runId, findingId, subjectId, decision, note, kpis } = params;
  const path = `run_snapshots/${runId}`;
  logFunctionCall('governanceService.syncFindingReviewToFirestore', {
    runId,
    findingId,
    decision,
  });

  try {
    await updateDoc(doc(db, 'run_snapshots', runId), {
      reviewedCount: kpis.reviewed_count,
      confirmedCount: kpis.confirmed_count,
      dismissedCount: kpis.dismissed_count,
      needsFollowUpCount: kpis.needs_follow_up_count,
      updatedAt: serverTimestamp(),
    });
  } catch (error: unknown) {
    handleFirestoreError(error, OperationType.UPDATE, path);
  }

  await recordAuditEvent({
    action: 'FINDING_REVIEWED',
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    targetType: 'finding',
    targetId: findingId,
    targetLabel: `${subjectId} (${findingId})`,
    summary: `${actor.email} recorded "${decision}" on ${subjectId} (${findingId}).`,
    metadataText: clampString(note || `runId=${runId}`, 500),
  });
}

/**
 * Pulls and downloads a formula-safe CSV or structured JSON governance report and
 * appends a `REPORT_PULLED` entry into the immutable audit trail.
 *
 * @param actor - Authenticated user pulling the report.
 * @param reportType - `'access_roster' | 'audit_trail' | 'run_history'`.
 * @param format - `'csv' | 'json'`.
 * @param data - Rows to serialize into the pulled report.
 */
export async function pullGovernanceReport(params: {
  actor: WorkspaceUserDoc;
  reportType: 'access_roster' | 'audit_trail' | 'run_history';
  format: 'csv' | 'json';
  users?: WorkspaceUserDoc[];
  logs?: AuditLogDoc[];
  runs?: RunSnapshotDoc[];
}): Promise<void> {
  const { actor, reportType, format, users = [], logs = [], runs = [] } = params;
  const stamp = new Date().toISOString().slice(0, 10);
  const filename = `cliniq_${reportType}_report_${stamp}.${format}`;
  logFunctionCall('governanceService.pullGovernanceReport', {
    reportType,
    format,
    actorEmail: actor.email,
  });

  let recordCount = 0;

  if (format === 'json') {
    const payload = {
      report_type: reportType,
      generated_at: new Date().toISOString(),
      pulled_by: actor.email,
      pulled_by_role: actor.role,
      concept_notice: APP_CONFIG.guardrails.conceptNotice,
      records:
        reportType === 'access_roster'
          ? users
          : reportType === 'audit_trail'
            ? logs
            : runs,
    };
    recordCount = payload.records.length;
    triggerBrowserDownload(
      filename,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    );
  } else {
    let headers: string[] = [];
    let rows: Array<Array<string | number>> = [];

    if (reportType === 'access_roster') {
      recordCount = users.length;
      headers = [
        'UID',
        'Email',
        'Display Name',
        'Role',
        'Approval Status',
        'Department',
        'Approved By',
        'Decision Note',
        'Created At',
        'Updated At',
      ];
      rows = users.map((u) => [
        u.uid,
        u.email,
        u.displayName,
        u.role,
        u.status,
        u.department,
        u.approvedByEmail,
        u.decisionNote,
        u.createdAtIso,
        u.updatedAtIso,
      ]);
    } else if (reportType === 'audit_trail') {
      recordCount = logs.length;
      headers = [
        'Log ID',
        'Timestamp',
        'Action',
        'Actor Email',
        'Actor Role',
        'Target Type',
        'Target ID',
        'Target Label',
        'Summary',
        'Metadata',
      ];
      rows = logs.map((l) => [
        l.logId,
        l.createdAtIso,
        l.action,
        l.actorEmail,
        l.actorRole,
        l.targetType,
        l.targetId,
        l.targetLabel,
        l.summary,
        l.metadataText,
      ]);
    } else {
      recordCount = runs.length;
      headers = [
        'Run ID',
        'Source Label',
        'Executed By',
        'Subjects',
        'Labs',
        'Adverse Events',
        'Total Flags',
        'High Priority',
        'Medium Priority',
        'Low Priority',
        'Reviewed',
        'Confirmed',
        'Dismissed',
        'Needs Follow-Up',
        'Status',
        'Created At',
      ];
      rows = runs.map((r) => [
        r.runId,
        r.sourceLabel,
        r.createdByEmail,
        r.subjectsCount,
        r.labsCount,
        r.adverseEventsCount,
        r.potentialFlags,
        r.highPriority,
        r.mediumPriority,
        r.lowPriority,
        r.reviewedCount,
        r.confirmedCount,
        r.dismissedCount,
        r.needsFollowUpCount,
        r.status,
        r.createdAtIso,
      ]);
    }

    const csv = [
      headers.map(escapeCsvCell).join(','),
      ...rows.map((r) => r.map(escapeCsvCell).join(',')),
    ].join('\n');
    triggerBrowserDownload(filename, csv, 'text/csv;charset=utf-8');
  }

  await recordAuditEvent({
    action: 'REPORT_PULLED',
    actorUid: actor.uid,
    actorEmail: actor.email,
    actorRole: actor.role,
    targetType: 'report',
    targetId: `${reportType}-${stamp}`,
    targetLabel: filename,
    summary: `${actor.email} pulled ${reportType.replace('_', ' ')} report (${format.toUpperCase()}, ${recordCount} records).`,
    metadataText: `format=${format}; recordCount=${recordCount}`,
  });
}

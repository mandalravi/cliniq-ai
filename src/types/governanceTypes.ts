/**
 * TypeScript Domain Contracts for ClinIQ AI RBAC, User Approvals, Audit Trail & Run Snapshots.
 *
 * Feature Overview:
 * Synchronizes frontend React components and Firestore persistence services verbatim
 * with `firebase-blueprint.json` and `firestore.rules`. Defines the three-tier RBAC
 * hierarchy (`super_admin`, `admin`, `reviewer`), approval lifecycle states (`pending`,
 * `approved`, `rejected`, `suspended`), immutable audit log action taxonomy, and
 * persisted clinical quality run snapshots for cross-session report pulling.
 *
 * Use Cases:
 * 1. Admin & Super Admin Approval Console: Typing user access requests, role grants,
 *    and pre-approved workspace invites.
 * 2. Immutable Governance Audit Trail: Typing chronological audit entries and filters.
 * 3. Pullable Governance Reports: Typing CSV/JSON report generators for access rosters,
 *    audit logs, and clinical run summaries.
 */

export enum WorkspaceRole {
  SuperAdmin = 'super_admin',
  Admin = 'admin',
  Reviewer = 'reviewer',
}

export enum ApprovalStatus {
  Pending = 'pending',
  Approved = 'approved',
  Rejected = 'rejected',
  Suspended = 'suspended',
}

export type AuditActionType =
  | 'USER_SIGN_IN'
  | 'ACCESS_REQUESTED'
  | 'USER_APPROVED'
  | 'USER_REJECTED'
  | 'USER_SUSPENDED'
  | 'USER_REACTIVATED'
  | 'ROLE_CHANGED'
  | 'INVITE_CREATED'
  | 'INVITE_REVOKED'
  | 'ANALYSIS_RUN_COMPLETED'
  | 'FINDING_REVIEWED'
  | 'REPORT_PULLED';

export type AuditTargetType =
  | 'user'
  | 'invite'
  | 'run'
  | 'finding'
  | 'report'
  | 'session';

export interface WorkspaceUserDoc {
  uid: string;
  email: string;
  displayName: string;
  department: string;
  requestReason: string;
  role: WorkspaceRole;
  status: ApprovalStatus;
  approvedByUid: string;
  approvedByEmail: string;
  decisionNote: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AccessInviteDoc {
  inviteId: string;
  email: string;
  assignedRole: 'reviewer' | 'admin';
  department: string;
  note: string;
  status: 'active' | 'claimed' | 'revoked';
  createdByUid: string;
  createdByEmail: string;
  createdAtIso: string;
  updatedAtIso: string;
}

export interface AuditLogDoc {
  logId: string;
  action: AuditActionType;
  actorUid: string;
  actorEmail: string;
  actorRole: 'super_admin' | 'admin' | 'reviewer' | 'pending';
  targetType: AuditTargetType;
  targetId: string;
  targetLabel: string;
  summary: string;
  metadataText: string;
  createdAtIso: string;
}

export interface RunSnapshotDoc {
  runId: string;
  sourceLabel: string;
  createdByUid: string;
  createdByEmail: string;
  subjectsCount: number;
  labsCount: number;
  adverseEventsCount: number;
  potentialFlags: number;
  highPriority: number;
  mediumPriority: number;
  lowPriority: number;
  reviewedCount: number;
  confirmedCount: number;
  dismissedCount: number;
  needsFollowUpCount: number;
  executiveOverview: string;
  status: 'completed' | 'archived';
  createdAtIso: string;
  updatedAtIso: string;
}

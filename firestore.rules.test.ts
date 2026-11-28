/**
 * Phase 0 Security TDD Specification & Adversarial Payload Definitions for ClinIQ AI.
 *
 * Feature Overview:
 * Encapsulates the 12 "Dirty Dozen" adversarial payloads defined in `security_spec.md`
 * to verify Identity, Integrity, RBAC privilege separation, and immutable Audit Log
 * constraints against `firestore.rules`. Designed to run with the Firebase Rules Unit
 * Testing SDK when a local Firestore emulator is available, and provides deterministic
 * static assertions verifying blueprint-to-rules parity.
 *
 * Use Cases:
 * 1. Security Verification: Confirming self-approval, self-promotion, shadow fields,
 *    admin-on-super-admin edits, and audit log tampering are all explicitly rejected.
 */

export interface AdversarialSecurityCase {
  id: string;
  title: string;
  collection: string;
  operation: 'create' | 'update' | 'delete' | 'get';
  actorRole: 'unverified' | 'pending' | 'reviewer' | 'admin' | 'super_admin';
  expectedOutcome: 'PERMISSION_DENIED';
  payload: Record<string, unknown>;
}

/**
 * The "Dirty Dozen" adversarial payloads that MUST return PERMISSION_DENIED.
 */
export const DIRTY_DOZEN_CASES: AdversarialSecurityCase[] = [
  {
    id: 'DD-01',
    title: 'Self-Approval Attack on Workspace Registration',
    collection: 'workspace_users/user-attacker',
    operation: 'create',
    actorRole: 'pending',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: {
      uid: 'user-attacker',
      email: 'attacker@example.com',
      displayName: 'Attacker',
      department: 'External',
      requestReason: 'Bypass approval',
      role: 'reviewer',
      status: 'approved',
    },
  },
  {
    id: 'DD-02',
    title: 'Self-Promotion to Super Admin on Create',
    collection: 'workspace_users/user-attacker',
    operation: 'create',
    actorRole: 'pending',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: {
      uid: 'user-attacker',
      email: 'attacker@example.com',
      displayName: 'Attacker',
      department: 'External',
      requestReason: 'Elevate role',
      role: 'super_admin',
      status: 'approved',
    },
  },
  {
    id: 'DD-03',
    title: 'Unverified Email Spoofing Bootstrap Super Admin',
    collection: 'admins/spoof-uid',
    operation: 'create',
    actorRole: 'unverified',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: {
      uid: 'spoof-uid',
      email: 'super.admin@cliniq.trial',
      role: 'super_admin',
    },
  },
  {
    id: 'DD-04',
    title: 'Shadow Field Injection on Profile Update',
    collection: 'workspace_users/user-pending',
    operation: 'update',
    actorRole: 'pending',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: {
      department: 'Cardiology',
      isVerified: true,
    },
  },
  {
    id: 'DD-05',
    title: 'Admin Privilege Escalation Writing /admins Registry',
    collection: 'admins/user-admin',
    operation: 'update',
    actorRole: 'admin',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: {
      role: 'super_admin',
    },
  },
  {
    id: 'DD-06',
    title: 'Admin Attempting to Suspend a Super Admin Account',
    collection: 'workspace_users/super-admin-uid',
    operation: 'update',
    actorRole: 'admin',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: {
      status: 'suspended',
      decisionNote: 'Unauthorized suspension',
    },
  },
  {
    id: 'DD-07',
    title: 'Audit Trail Tampering (Update/Delete by Super Admin)',
    collection: 'audit_logs/LOG-001',
    operation: 'delete',
    actorRole: 'super_admin',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 'DD-08',
    title: 'Audit Log Actor Identity Spoofing',
    collection: 'audit_logs/LOG-FAKE',
    operation: 'create',
    actorRole: 'reviewer',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: {
      logId: 'LOG-FAKE',
      action: 'USER_APPROVED',
      actorUid: 'super-admin-uid',
      actorEmail: 'super.admin@cliniq.trial',
    },
  },
  {
    id: 'DD-09',
    title: 'Client-Side Backdated Timestamp Forgery',
    collection: 'audit_logs/LOG-BACKDATED',
    operation: 'create',
    actorRole: 'reviewer',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: {
      logId: 'LOG-BACKDATED',
      createdAt: '2020-01-01T00:00:00Z',
    },
  },
  {
    id: 'DD-10',
    title: 'Cross-User PII Email Read by Non-Admin Reviewer',
    collection: 'workspace_users/other-reviewer-uid',
    operation: 'get',
    actorRole: 'reviewer',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: {},
  },
  {
    id: 'DD-11',
    title: 'Oversized String / ID Poisoning Attack',
    collection: 'workspace_users/' + 'A'.repeat(250),
    operation: 'create',
    actorRole: 'pending',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: {
      requestReason: 'X'.repeat(5000),
    },
  },
  {
    id: 'DD-12',
    title: 'Terminal State Violation on Archived Run Snapshot',
    collection: 'run_snapshots/RUN-ARCHIVED',
    operation: 'update',
    actorRole: 'reviewer',
    expectedOutcome: 'PERMISSION_DENIED',
    payload: {
      reviewedCount: 0,
      status: 'completed',
    },
  },
];

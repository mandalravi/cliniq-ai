# ClinIQ AI — Firestore Security Specification (Phase 0 TDD)

## 1. Core Data & RBAC Invariants
1. **Master Privilege Separation**: Elevated authority (`super_admin`, `admin`) is NEVER trusted from client-editable user profile fields or custom JWT claims. Authority is derived strictly from:
   - Bootstrapped Super Admin verified email (`super.admin@cliniq.trial` with `request.auth.token.email_verified == true`), OR
   - Trusted `/admins/{uid}` documents writable exclusively by a `super_admin`.
2. **No Self-Approval or Self-Promotion**: When any non-bootstrap user creates `/workspace_users/{uid}`, `role` MUST be `'reviewer'` and `status` MUST be `'pending'`. Users cannot modify `role`, `status`, `approvedByUid`, `approvedByEmail`, or `decisionNote` on their own profile.
3. **Admin vs. Super Admin Boundaries**:
   - `super_admin` can approve/reject/suspend any user, promote/demote `admin` and `reviewer` roles, and manage `/admins/{uid}` grants.
   - `admin` can approve/reject/suspend `reviewer` accounts (`existing().role == 'reviewer' && incoming().role == 'reviewer'`) and create `reviewer` invites, but CANNOT touch `super_admin` accounts, assign `admin`/`super_admin` roles, or write `/admins/{uid}`.
4. **Immutable Append-Only Audit Trail**: `/audit_logs/{logId}` strictly enforces `allow update, delete: if false;` (even for Super Admins). Every entry must match `actorUid == request.auth.uid`, `actorEmail == request.auth.token.email`, and `createdAt == request.time`.
5. **PII Isolation & Query Enforcement**: `/workspace_users` contains user email addresses; `get` is restricted to `isOwner(userId)` or `isAdminOrSuperAdmin()`. `list` on `workspace_users` and `access_invites` is restricted strictly to `isAdminOrSuperAdmin()`; `list` on `audit_logs` and `run_snapshots` enforces either `resource.data.actorUid == request.auth.uid` / `resource.data.createdByUid == request.auth.uid` or `isAdminOrSuperAdmin()`.
6. **Temporal & Structural Integrity**: Every `createdAt` / `updatedAt` field must equal `request.time`, every string has explicit `.size()` bounds synchronized with `firebase-blueprint.json`, every document ID satisfies `isValidId()`, and every write enforces exact `hasAll` / `hasOnly` key allowlists.

## 2. The "Dirty Dozen" Adversarial Test Payloads (All MUST Return `PERMISSION_DENIED`)
1. **Self-Approval Attack**: Standard user creates `/workspace_users/{uid}` with `status: "approved"` instead of `"pending"`.
2. **Self-Promotion Attack**: Standard user creates `/workspace_users/{uid}` with `role: "super_admin"` or `"admin"`.
3. **Unverified Email Spoofing**: Unverified token (`email_verified: false`) attempting to act as `super.admin@cliniq.trial`.
4. **Shadow Field Injection**: User updates own `department` while smuggling ghost field `isVerified: true` into `/workspace_users/{uid}`.
5. **Admin Privilege Escalation**: An `admin` attempting to write `/admins/{uid}` to promote themselves to `super_admin`.
6. **Admin Modifying Super Admin**: An `admin` attempting to suspend or demote a `super_admin` record in `/workspace_users/{superAdminUid}`.
7. **Audit Log Tampering**: Even a `super_admin` attempting `update` or `delete` on `/audit_logs/{logId}`.
8. **Audit Actor Spoofing**: User writing `/audit_logs/{logId}` with `actorUid` set to another user's UID.
9. **Client Timestamp Forgery**: Creating a document with a backdated `createdAt` client timestamp instead of `request.time`.
10. **PII Cross-User Read**: Regular `reviewer` attempting `get` on another user's `/workspace_users/{otherUid}` document.
11. **ID Poisoning / Denial of Wallet**: Writing a 2KB invalid document ID or an oversized 5,000-character `requestReason` string exceeding `maxLength: 500`.
12. **Terminal State Violation**: Non-admin attempting to update an `archived` `run_snapshots/{runId}` record or altering immutable `createdByUid` / `createdAt`.

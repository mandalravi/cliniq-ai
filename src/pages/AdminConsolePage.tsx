/**
 * Admin & Super Admin User Approval Console and RBAC Governance Workspace.
 *
 * Feature Overview:
 * Empowers authorized **Super Admins** and **Admins** to govern workspace access in real
 * time backed by Cloud Firestore and hardened `firestore.rules`:
 *   - **4-Column Governance KPI Strip**: Pending Approval Requests, Approved Members,
 *     Elevated Admins & Super Admins, and Active Pre-Approved Invitations.
 *   - **Workspace User Directory & Approval Queue**: Filterable by status (`All`,
 *     `Pending`, `Approved`, `Rejected`, `Suspended`) and searchable by email/department.
 *     Automatically surfaces a **Pre-Approved Invite Match** indicator when a waiting
 *     user matches an active invitation.
 *   - **Tiered Governance Action Panel**:
 *     - *Admins* can Approve, Reject, Suspend, or Reactivate `Clinical Reviewer` accounts
 *       with a governance note.
 *     - *Super Admins* can govern all accounts AND promote/demote roles across
 *       `Clinical Reviewer`, `Admin`, and `Super Admin` (synchronizing `/admins/{uid}`).
 *   - **Pre-Approved Invitations Manager**: Issue and revoke pre-approved email invites
 *     (Admins issue Reviewer invites; Super Admins issue Reviewer or Admin invites).
 *   - **Quick Access Roster Export**: One-click CSV/JSON pull directly from the console
 *     with automatic `REPORT_PULLED` audit logging.
 *
 * Use Cases:
 * 1. Approving New Reviewers: Reviewing pending access justifications and unlocking
 *    the user's browser session instantaneously.
 * 2. Delegating Admin Authority: Super Admin promoting a trusted QA Lead to `Admin`
 *    so they can independently manage clinical reviewer onboarding.
 */

import {
  CheckCircle2,
  Download,
  MailPlus,
  Search,
  ShieldAlert,
  ShieldCheck,
  UserCheck,
  UserX,
} from 'lucide-react';
import { FormEvent, useMemo, useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import {
  applyUserGovernanceDecision,
  createAccessInvite,
  pullGovernanceReport,
  revokeAccessInvite,
} from '../services/governanceService';
import {
  type AccessInviteDoc,
  ApprovalStatus,
  WorkspaceRole,
  type WorkspaceUserDoc,
} from '../types/governanceTypes';
import { logFunctionCall } from '../utils/logger';

interface AdminConsolePageProps {
  currentUser: WorkspaceUserDoc;
  users: WorkspaceUserDoc[];
  invites: AccessInviteDoc[];
}

type StatusTab = 'all' | ApprovalStatus;

/**
 * Formats an ISO timestamp string into a concise clinical governance date/time.
 *
 * @param iso - ISO 8601 date-time string.
 * @returns Readable date-time string.
 */
function formatDate(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    month: 'short',
    day: '2-digit',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Maps approval status to clean clinical text styling (zero pill enclosures).
 *
 * @param status - ApprovalStatus enum value.
 * @returns Label and Tailwind text color class.
 */
function statusStyle(status: ApprovalStatus): { label: string; cls: string } {
  switch (status) {
    case ApprovalStatus.Approved:
      return { label: 'Approved', cls: 'text-[#0D9488] font-semibold' };
    case ApprovalStatus.Pending:
      return { label: 'Pending', cls: 'text-[#D97706] font-semibold' };
    case ApprovalStatus.Rejected:
      return { label: 'Rejected', cls: 'text-[#DC2626] font-semibold' };
    default:
      return { label: 'Suspended', cls: 'text-slate-500 font-semibold' };
  }
}

/**
 * Maps RBAC role to explicit clinical typography.
 *
 * @param role - WorkspaceRole enum value.
 * @returns Label and Tailwind text class.
 */
function roleStyle(role: WorkspaceRole): { label: string; cls: string } {
  switch (role) {
    case WorkspaceRole.SuperAdmin:
      return {
        label: APP_CONFIG.governance.roleLabels.super_admin,
        cls: 'text-[#0F172A] font-semibold',
      };
    case WorkspaceRole.Admin:
      return {
        label: APP_CONFIG.governance.roleLabels.admin,
        cls: 'text-[#2563EB] font-semibold',
      };
    default:
      return {
        label: APP_CONFIG.governance.roleLabels.reviewer,
        cls: 'text-slate-700',
      };
  }
}

/**
 * Renders the Admin & Super Admin Governance Console.
 *
 * @param props - Authenticated admin/super_admin, real-time users list, and invites list.
 * @returns Full RBAC approval and invitation management view.
 */
export function AdminConsolePage({
  currentUser,
  users,
  invites,
}: AdminConsolePageProps) {
  const isSuperAdmin = currentUser.role === WorkspaceRole.SuperAdmin;

  const [statusFilter, setStatusFilter] = useState<StatusTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUid, setSelectedUid] = useState<string | null>(null);
  const [decisionNote, setDecisionNote] = useState('');
  const [pendingRoleSelection, setPendingRoleSelection] =
    useState<WorkspaceRole>(WorkspaceRole.Reviewer);
  const [actionBusy, setActionBusy] = useState(false);
  const [bannerMessage, setBannerMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  // Pre-approved invite form state
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<'reviewer' | 'admin'>('reviewer');
  const [inviteDepartment, setInviteDepartment] = useState('');
  const [inviteNote, setInviteNote] = useState('');
  const [inviteBusy, setInviteBusy] = useState(false);

  const activeInvitesByEmail = useMemo(() => {
    const map = new Map<string, AccessInviteDoc>();
    for (const inv of invites) {
      if (inv.status === 'active') {
        map.set(inv.email.toLowerCase(), inv);
      }
    }
    return map;
  }, [invites]);

  const counts = useMemo(() => {
    let pending = 0;
    let approved = 0;
    let elevated = 0;
    for (const u of users) {
      if (u.status === ApprovalStatus.Pending) pending += 1;
      if (u.status === ApprovalStatus.Approved) approved += 1;
      if (
        u.role === WorkspaceRole.SuperAdmin ||
        u.role === WorkspaceRole.Admin
      ) {
        elevated += 1;
      }
    }
    const activeInvites = invites.filter((i) => i.status === 'active').length;
    return { pending, approved, elevated, activeInvites };
  }, [users, invites]);

  const filteredUsers = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter !== 'all' && u.status !== statusFilter) return false;
      if (q) {
        const hay = `${u.email} ${u.displayName} ${u.department} ${u.role}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [users, statusFilter, searchQuery]);

  const selectedUser = useMemo(
    () => users.find((u) => u.uid === selectedUid) ?? null,
    [users, selectedUid],
  );

  /**
   * Opens the inline governance drawer/card for a specific user row.
   *
   * @param target - Selected `WorkspaceUserDoc`.
   */
  const handleSelectUser = (target: WorkspaceUserDoc) => {
    logFunctionCall('AdminConsolePage.handleSelectUser', {
      targetEmail: target.email,
      status: target.status,
    });
    setSelectedUid(target.uid);
    const matchingInv = activeInvitesByEmail.get(target.email.toLowerCase());
    setPendingRoleSelection(
      matchingInv && isSuperAdmin && matchingInv.assignedRole === 'admin'
        ? WorkspaceRole.Admin
        : target.role,
    );
    setDecisionNote(target.decisionNote || '');
    setBannerMessage(null);
    setErrorMessage(null);
  };

  /**
   * Checks whether the current actor is permitted to govern the target user.
   *
   * @param target - Target workspace user.
   * @returns `true` if allowed by RBAC policy.
   */
  const canGovernUser = (target: WorkspaceUserDoc): boolean => {
    if (target.uid === currentUser.uid) return false;
    if (isSuperAdmin) return true;
    return target.role === WorkspaceRole.Reviewer;
  };

  /**
   * Applies an Approve, Reject, Suspend, Reactivate, or Role Update action via Firestore.
   *
   * @param target - Target workspace user.
   * @param nextStatus - Desired `ApprovalStatus`.
   * @param nextRole - Desired `WorkspaceRole`.
   */
  const handleApplyDecision = async (
    target: WorkspaceUserDoc,
    nextStatus: ApprovalStatus,
    nextRole: WorkspaceRole,
  ) => {
    logFunctionCall('AdminConsolePage.handleApplyDecision', {
      targetEmail: target.email,
      nextStatus,
      nextRole,
    });
    setActionBusy(true);
    setBannerMessage(null);
    setErrorMessage(null);
    try {
      const matchInv = activeInvitesByEmail.get(target.email.toLowerCase());
      await applyUserGovernanceDecision({
        actor: currentUser,
        target,
        nextStatus,
        nextRole: isSuperAdmin ? nextRole : target.role,
        decisionNote:
          decisionNote.trim() ||
          `Status updated to ${nextStatus} by ${currentUser.email}`,
        matchingInviteId: matchInv?.inviteId,
      });
      setBannerMessage(
        `Updated ${target.email} -> ${nextStatus} (${isSuperAdmin ? nextRole : target.role}). Logged to immutable Audit Trail.`,
      );
      setSelectedUid(null);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error
          ? err.message
          : 'Failed to update user access decision.',
      );
    } finally {
      setActionBusy(false);
    }
  };

  /**
   * Creates a new pre-approved email invitation in Firestore.
   *
   * @param event - Form submission event.
   */
  const handleCreateInvite = async (event: FormEvent) => {
    event.preventDefault();
    logFunctionCall('AdminConsolePage.handleCreateInvite', {
      inviteEmail,
      inviteRole,
    });
    setInviteBusy(true);
    setBannerMessage(null);
    setErrorMessage(null);
    try {
      await createAccessInvite(currentUser, {
        email: inviteEmail,
        assignedRole: isSuperAdmin ? inviteRole : 'reviewer',
        department: inviteDepartment,
        note: inviteNote,
      });
      setBannerMessage(
        `Created pre-approved ${isSuperAdmin ? inviteRole : 'reviewer'} invitation for ${inviteEmail.toLowerCase()}.`,
      );
      setInviteEmail('');
      setInviteDepartment('');
      setInviteNote('');
      setInviteRole('reviewer');
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to create invitation.',
      );
    } finally {
      setInviteBusy(false);
    }
  };

  /**
   * Revokes an active workspace email invitation.
   *
   * @param invite - Active invitation to revoke.
   */
  const handleRevokeInvite = async (invite: AccessInviteDoc) => {
    logFunctionCall('AdminConsolePage.handleRevokeInvite', {
      inviteId: invite.inviteId,
    });
    setErrorMessage(null);
    setBannerMessage(null);
    try {
      await revokeAccessInvite(currentUser, invite);
      setBannerMessage(`Revoked invitation for ${invite.email}.`);
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to revoke invitation.',
      );
    }
  };

  /**
   * Pulls the complete User Access & RBAC Roster report (CSV or JSON).
   *
   * @param format - `'csv'` or `'json'`.
   */
  const handlePullRoster = async (format: 'csv' | 'json') => {
    logFunctionCall('AdminConsolePage.handlePullRoster', { format });
    setErrorMessage(null);
    try {
      await pullGovernanceReport({
        actor: currentUser,
        reportType: 'access_roster',
        format,
        users,
      });
      setBannerMessage(
        `Pulled User Access Roster (${format.toUpperCase()}) and recorded REPORT_PULLED in Audit Trail.`,
      );
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to export user roster.',
      );
    }
  };

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <div className="text-xs font-mono text-[#0D9488] font-medium">
            Signed in as {roleStyle(currentUser.role).label} · {currentUser.email}
          </div>
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Admin & Super Admin Access Governance
          </h1>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            {isSuperAdmin
              ? 'Full Super Admin authority: approve or suspend any workspace member, promote or demote Admin and Super Admin roles, and issue pre-approved invitations.'
              : 'Delegated Admin authority: approve, reject, or suspend Clinical Reviewer requests and create Reviewer invitations. Role promotion requires a Super Admin.'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => void handlePullRoster('csv')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Pull Roster CSV</span>
          </button>
          <button
            type="button"
            onClick={() => void handlePullRoster('json')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Pull Roster JSON</span>
          </button>
        </div>
      </div>

      {/* Feedback Alerts */}
      {bannerMessage && (
        <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-md text-xs text-[#0D9488] flex items-center gap-2">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{bannerMessage}</span>
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-[#DC2626] flex items-center gap-2"
        >
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* 4-Column Governance KPI Strip */}
      <section className="grid grid-cols-2 xl:grid-cols-4 gap-4">
        <button
          type="button"
          onClick={() => setStatusFilter(ApprovalStatus.Pending)}
          className="text-left bg-white border border-slate-200 hover:border-amber-300 rounded-lg p-5 space-y-1.5 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-500">Pending approvals</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[#D97706]">
            {counts.pending}
          </div>
          <div className="text-xs text-slate-500">Awaiting Admin review</div>
        </button>

        <button
          type="button"
          onClick={() => setStatusFilter(ApprovalStatus.Approved)}
          className="text-left bg-white border border-slate-200 hover:border-teal-300 rounded-lg p-5 space-y-1.5 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-500">Approved members</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[#0D9488]">
            {counts.approved}
          </div>
          <div className="text-xs text-slate-500">Active workspace access</div>
        </button>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-1.5">
          <div className="text-xs text-slate-500">Admins & Super Admins</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[#0F172A]">
            {counts.elevated}
          </div>
          <div className="text-xs text-slate-500">Elevated governance roles</div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-1.5">
          <div className="text-xs text-slate-500">Active invites</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[#2563EB]">
            {counts.activeInvites}
          </div>
          <div className="text-xs text-slate-500">Pre-approved emails</div>
        </div>
      </section>

      {/* Selected User Governance Action Card */}
      {selectedUser && (
        <section className="bg-white border border-teal-300 rounded-lg p-6 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-200">
            <div className="space-y-1">
              <div className="text-xs font-mono text-[#0D9488]">
                Governing User Account · {selectedUser.uid}
              </div>
              <h2 className="text-base font-bold text-[#0F172A]">
                {selectedUser.displayName} ({selectedUser.email})
              </h2>
              <div className="text-xs text-slate-600">
                Department: {selectedUser.department || 'Not provided'} · Current:{' '}
                <span className={statusStyle(selectedUser.status).cls}>
                  {statusStyle(selectedUser.status).label}
                </span>{' '}
                · {roleStyle(selectedUser.role).label}
              </div>
              {selectedUser.requestReason && (
                <div className="text-xs text-slate-700 pt-1">
                  <span className="font-semibold text-[#0F172A]">Request reason:</span>{' '}
                  {selectedUser.requestReason}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => setSelectedUid(null)}
              className="text-xs text-slate-500 hover:text-[#0F172A] underline cursor-pointer"
            >
              Close panel
            </button>
          </div>

          {!canGovernUser(selectedUser) ? (
            <div className="text-xs text-slate-600">
              {selectedUser.uid === currentUser.uid
                ? 'You cannot modify your own approval status or demote your own active session.'
                : 'This account holds an Admin or Super Admin role. Only a Super Admin can modify elevated accounts.'}
            </div>
          ) : (
            <div className="space-y-4">
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="gov-role-select"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Assigned Workspace Role{' '}
                    {!isSuperAdmin && (
                      <span className="text-slate-400 font-normal">
                        (Super Admin required to change)
                      </span>
                    )}
                  </label>
                  <select
                    id="gov-role-select"
                    disabled={!isSuperAdmin}
                    value={pendingRoleSelection}
                    onChange={(e) =>
                      setPendingRoleSelection(e.target.value as WorkspaceRole)
                    }
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 disabled:bg-slate-50 disabled:text-slate-500 rounded-md text-slate-900 focus:outline-none focus:border-[#0D9488]"
                  >
                    <option value={WorkspaceRole.Reviewer}>Clinical Reviewer</option>
                    <option value={WorkspaceRole.Admin}>Admin (Can approve Reviewers)</option>
                    <option value={WorkspaceRole.SuperAdmin}>
                      Super Admin (Full RBAC & Role Promotion)
                    </option>
                  </select>
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor="gov-note-input"
                    className="block text-xs font-medium text-slate-700"
                  >
                    Governance Decision Note (Recorded in Audit Trail)
                  </label>
                  <input
                    id="gov-note-input"
                    type="text"
                    maxLength={500}
                    value={decisionNote}
                    onChange={(e) => setDecisionNote(e.target.value)}
                    placeholder="e.g. Verified clinical delegation log for Study CLQ-2026"
                    className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0D9488]"
                  />
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2.5 pt-2">
                <button
                  type="button"
                  disabled={actionBusy}
                  onClick={() =>
                    void handleApplyDecision(
                      selectedUser,
                      ApprovalStatus.Approved,
                      pendingRoleSelection,
                    )
                  }
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  <UserCheck className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>
                    {selectedUser.status === ApprovalStatus.Approved
                      ? 'Save Role & Approval'
                      : 'Approve Workspace Access'}
                  </span>
                </button>

                {selectedUser.status === ApprovalStatus.Pending && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      void handleApplyDecision(
                        selectedUser,
                        ApprovalStatus.Rejected,
                        WorkspaceRole.Reviewer,
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#DC2626] bg-white border border-red-300 hover:bg-red-50 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                  >
                    <UserX className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Reject Request</span>
                  </button>
                )}

                {selectedUser.status === ApprovalStatus.Approved && (
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      void handleApplyDecision(
                        selectedUser,
                        ApprovalStatus.Suspended,
                        pendingRoleSelection,
                      )
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-[#DC2626] bg-white border border-red-300 hover:bg-red-50 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                  >
                    <ShieldAlert className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Suspend Access</span>
                  </button>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* Workspace User Directory Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 flex flex-col lg:flex-row lg:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search user email, name, or department..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0D9488]"
            />
          </div>

          <div
            role="group"
            aria-label="Filter users by approval status"
            className="inline-flex flex-wrap border border-slate-300 rounded-md overflow-hidden text-xs"
          >
            {(
              [
                'all',
                ApprovalStatus.Pending,
                ApprovalStatus.Approved,
                ApprovalStatus.Rejected,
                ApprovalStatus.Suspended,
              ] as const
            ).map((tab) => {
              const active = statusFilter === tab;
              return (
                <button
                  key={tab}
                  type="button"
                  onClick={() => setStatusFilter(tab)}
                  className={`px-3 py-1.5 font-medium capitalize transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {tab}
                </button>
              );
            })}
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">User & Email</th>
                <th className="py-3 px-4">Department & Reason</th>
                <th className="py-3 px-4">Role</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4">Last Governed</th>
                <th className="py-3 px-4 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 align-top">
              {filteredUsers.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-10 px-4 text-center text-slate-500">
                    No workspace users match the current filter.
                  </td>
                </tr>
              ) : (
                filteredUsers.map((u) => {
                  const st = statusStyle(u.status);
                  const rl = roleStyle(u.role);
                  const matchInv = activeInvitesByEmail.get(u.email.toLowerCase());
                  const editable = canGovernUser(u);
                  return (
                    <tr key={u.uid} className="hover:bg-slate-50/80">
                      <td className="py-3.5 px-4">
                        <div className="font-semibold text-[#0F172A]">
                          {u.displayName}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          {u.email}
                        </div>
                        {matchInv && u.status === ApprovalStatus.Pending && (
                          <div className="text-[11px] font-medium text-[#0D9488] mt-1">
                            Pre-approved invite match ({matchInv.assignedRole})
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 max-w-xs space-y-0.5">
                        <div className="text-slate-800">
                          {u.department || 'Unassigned department'}
                        </div>
                        {u.requestReason && (
                          <div className="text-[11px] text-slate-500 line-clamp-2">
                            {u.requestReason}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={rl.cls}>{rl.label}</span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={st.cls}>{st.label}</span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono text-[11px] text-slate-500">
                        <div>{formatDate(u.updatedAtIso)}</div>
                        {u.approvedByEmail && (
                          <div className="text-slate-400">by {u.approvedByEmail}</div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        {editable ? (
                          <button
                            type="button"
                            onClick={() => handleSelectUser(u)}
                            className="px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-slate-300 hover:border-[#0D9488] hover:text-[#0D9488] rounded-md transition-colors cursor-pointer"
                          >
                            {u.status === ApprovalStatus.Pending
                              ? 'Review Request'
                              : 'Manage'}
                          </button>
                        ) : (
                          <span className="text-[11px] text-slate-400">
                            {u.uid === currentUser.uid ? 'Current session' : 'Super Admin only'}
                          </span>
                        )}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Split Lower Section: Pre-Approved Invitations + Role Matrix */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex items-center gap-2">
            <MailPlus className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#0F172A]">
              Pre-Approved Email Invitations
            </h2>
          </div>

          <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <input
              type="email"
              required
              maxLength={254}
              value={inviteEmail}
              onChange={(e) => setInviteEmail(e.target.value)}
              placeholder="colleague@clinicalsite.org"
              aria-label="Invited work email"
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0D9488]"
            />
            <select
              aria-label="Assigned invite role"
              value={inviteRole}
              onChange={(e) =>
                setInviteRole(e.target.value as 'reviewer' | 'admin')
              }
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 focus:outline-none focus:border-[#0D9488]"
            >
              <option value="reviewer">Clinical Reviewer</option>
              {isSuperAdmin && (
                <option value="admin">Admin (Super Admin grant)</option>
              )}
            </select>
            <input
              type="text"
              maxLength={120}
              value={inviteDepartment}
              onChange={(e) => setInviteDepartment(e.target.value)}
              placeholder="Department / Trial Site"
              aria-label="Invited user department"
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0D9488]"
            />
            <input
              type="text"
              maxLength={500}
              value={inviteNote}
              onChange={(e) => setInviteNote(e.target.value)}
              placeholder="Onboarding reference note"
              aria-label="Invitation note"
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0D9488]"
            />
            <div className="sm:col-span-2 flex justify-end">
              <button
                type="submit"
                disabled={inviteBusy}
                className="px-4 py-2 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
              >
                {inviteBusy ? 'Creating invite...' : 'Create Pre-Approved Invite'}
              </button>
            </div>
          </form>

          {invites.length > 0 && (
            <div className="pt-4 border-t border-slate-200 divide-y divide-slate-100 text-xs">
              {invites.slice(0, 8).map((inv) => (
                <div
                  key={inv.inviteId}
                  className="py-2.5 flex flex-wrap items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-mono font-medium text-[#0F172A]">
                      {inv.email}
                    </div>
                    <div className="text-[11px] text-slate-500">
                      Role: {inv.assignedRole} · {inv.department || 'General'} · Status:{' '}
                      <span className="font-medium text-slate-700">{inv.status}</span>
                    </div>
                  </div>
                  {inv.status === 'active' && (
                    <button
                      type="button"
                      onClick={() => void handleRevokeInvite(inv)}
                      className="text-xs text-[#DC2626] hover:underline cursor-pointer"
                    >
                      Revoke
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-4">
          <div className="flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
            <h2 className="text-base font-semibold text-[#0F172A]">
              RBAC Authority Boundaries
            </h2>
          </div>

          <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
            <div className="pb-3 border-b border-slate-100">
              <div className="font-semibold text-[#0F172A]">Super Admin</div>
              <p className="mt-0.5">
                Full control over workspace access, Admin & Super Admin role promotions via
                the protected <span className="font-mono">/admins</span> registry, pre-approved
                invites, and complete governance audit reports.
              </p>
            </div>
            <div className="pb-3 border-b border-slate-100">
              <div className="font-semibold text-[#2563EB]">Admin</div>
              <p className="mt-0.5">
                Approves, rejects, or suspends Clinical Reviewer accounts, creates Reviewer
                invitations, and pulls workspace audit & run reports. Enforced in Firestore
                rules to prevent modifying elevated Admin or Super Admin accounts.
              </p>
            </div>
            <div>
              <div className="font-semibold text-slate-800">Clinical Reviewer</div>
              <p className="mt-0.5">
                Enters the clinical QA workspace only when <span className="font-mono">status = approved</span>.
                Uploads trial tables, triages findings, saves human sign-off decisions, and pulls
                own clinical reports.
              </p>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

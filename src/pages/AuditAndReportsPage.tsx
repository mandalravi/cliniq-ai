/**
 * Immutable Audit Trail & Pullable Governance Reports Center.
 *
 * Feature Overview:
 * Delivers an executive governance and compliance hub backed directly by Cloud Firestore's
 * append-only `/audit_logs` ledger and persisted `/run_snapshots` collection:
 *   1. **Pullable Governance Reports (CSV & JSON)**:
 *      - *User Access & RBAC Roster* (Admins & Super Admins)
 *      - *Immutable Audit Trail Ledger* (Filtered or Full)
 *      - *Clinical Quality Run History* (Persisted across sessions)
 *      Every report pull automatically writes a `REPORT_PULLED` entry into `/audit_logs`.
 *   2. **Persisted Clinical Run History Table**: Displays all historical runs saved to
 *      Firestore with subject/lab/AE volumes, High/Medium/Low flag counts, and human
 *      review completion progress.
 *   3. **Real-Time Immutable Audit Trail Explorer**: Filterable by action type, actor
 *      role, and keyword search across emails, target IDs, and summaries.
 *
 * Use Cases:
 * 1. Compliance Audits: Pulling a timestamped CSV/JSON ledger proving who approved each
 *    reviewer, when roles changed, and who signed off on clinical flags.
 * 2. Cross-Session QA Tracking: Reviewing historical analysis runs and pulling summary
 *    KPI reports even after browser refreshes or new sessions.
 */

import {
  CheckCircle2,
  Download,
  FileJson,
  History,
  Lock,
  Printer,
  Search,
  ShieldAlert,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { pullGovernanceReport } from '../services/governanceService';
import {
  type AuditActionType,
  type AuditLogDoc,
  type RunSnapshotDoc,
  WorkspaceRole,
  type WorkspaceUserDoc,
} from '../types/governanceTypes';
import { logFunctionCall } from '../utils/logger';

interface AuditAndReportsPageProps {
  currentUser: WorkspaceUserDoc;
  users: WorkspaceUserDoc[];
  auditLogs: AuditLogDoc[];
  runSnapshots: RunSnapshotDoc[];
}

const ACTION_OPTIONS: Array<{ value: 'ALL' | AuditActionType; label: string }> = [
  { value: 'ALL', label: 'All audit actions' },
  { value: 'USER_SIGN_IN', label: 'User Sign-In' },
  { value: 'ACCESS_REQUESTED', label: 'Access Requested' },
  { value: 'USER_APPROVED', label: 'User Approved' },
  { value: 'USER_REJECTED', label: 'User Rejected' },
  { value: 'USER_SUSPENDED', label: 'User Suspended' },
  { value: 'USER_REACTIVATED', label: 'User Reactivated' },
  { value: 'ROLE_CHANGED', label: 'Role Changed' },
  { value: 'INVITE_CREATED', label: 'Invite Created' },
  { value: 'INVITE_REVOKED', label: 'Invite Revoked' },
  { value: 'ANALYSIS_RUN_COMPLETED', label: 'Analysis Run Completed' },
  { value: 'FINDING_REVIEWED', label: 'Finding Reviewed' },
  { value: 'REPORT_PULLED', label: 'Report Pulled' },
];

/**
 * Formats an ISO timestamp for tabular audit trail display.
 *
 * @param iso - ISO 8601 date-time string.
 * @returns Compact date-time string.
 */
function formatAuditTime(iso: string): string {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
  });
}

/**
 * Maps an audit action type to clinical color emphasis.
 *
 * @param action - Canonical `AuditActionType`.
 * @returns Tailwind text styling class.
 */
function actionColorClass(action: AuditActionType): string {
  switch (action) {
    case 'USER_APPROVED':
    case 'USER_REACTIVATED':
    case 'ANALYSIS_RUN_COMPLETED':
      return 'text-[#0D9488] font-semibold';
    case 'USER_REJECTED':
    case 'USER_SUSPENDED':
    case 'INVITE_REVOKED':
      return 'text-[#DC2626] font-semibold';
    case 'ROLE_CHANGED':
    case 'ACCESS_REQUESTED':
      return 'text-[#D97706] font-semibold';
    case 'REPORT_PULLED':
    case 'FINDING_REVIEWED':
      return 'text-[#2563EB] font-semibold';
    default:
      return 'text-slate-700 font-medium';
  }
}

/**
 * Renders the Immutable Audit Trail & Pullable Governance Reports screen.
 *
 * @param props - Current user, workspace users, audit logs, and persisted run snapshots.
 * @returns Governance reporting and audit trail layout.
 */
export function AuditAndReportsPage({
  currentUser,
  users,
  auditLogs,
  runSnapshots,
}: AuditAndReportsPageProps) {
  const isElevated =
    currentUser.role === WorkspaceRole.SuperAdmin ||
    currentUser.role === WorkspaceRole.Admin;

  const [actionFilter, setActionFilter] = useState<'ALL' | AuditActionType>('ALL');
  const [roleFilter, setRoleFilter] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState('');
  const [pullBusy, setPullBusy] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const filteredLogs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (actionFilter !== 'ALL' && log.action !== actionFilter) return false;
      if (roleFilter !== 'ALL' && log.actorRole !== roleFilter) return false;
      if (q) {
        const hay = `${log.logId} ${log.action} ${log.actorEmail} ${log.targetId} ${log.targetLabel} ${log.summary} ${log.metadataText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [auditLogs, actionFilter, roleFilter, searchQuery]);

  /**
   * Executes a governance report pull (CSV or JSON) and records `REPORT_PULLED`.
   *
   * @param reportType - Report family to pull.
   * @param format - `'csv'` or `'json'`.
   */
  const handlePull = async (
    reportType: 'access_roster' | 'audit_trail' | 'run_history',
    format: 'csv' | 'json',
  ) => {
    const key = `${reportType}-${format}`;
    logFunctionCall('AuditAndReportsPage.handlePull', { reportType, format });
    setPullBusy(key);
    setNotice(null);
    setErrorMessage(null);
    try {
      await pullGovernanceReport({
        actor: currentUser,
        reportType,
        format,
        users,
        logs: filteredLogs,
        runs: runSnapshots,
      });
      setNotice(
        `Exported ${reportType.replace('_', ' ')} (${format.toUpperCase()}) and logged REPORT_PULLED in the immutable audit trail.`,
      );
    } catch (err: unknown) {
      setErrorMessage(
        err instanceof Error ? err.message : 'Unable to pull requested report.',
      );
    } finally {
      setPullBusy(null);
    }
  };

  return (
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 print:hidden">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Audit Trail & Pullable Reports
          </h1>
          <p className="text-xs text-slate-600 max-w-2xl leading-relaxed">
            Pull formula-safe CSV or structured JSON governance dossiers at any time. Every
            access approval, role change, clinical run, finding decision, and report export
            is appended to an immutable Firestore audit ledger.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            logFunctionCall('AuditAndReportsPage.print', {});
            window.print();
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer self-start md:self-auto"
        >
          <Printer className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Print Audit View</span>
        </button>
      </div>

      {notice && (
        <div className="p-3.5 bg-teal-50 border border-teal-200 rounded-md text-xs text-[#0D9488] flex items-center gap-2 print:hidden">
          <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{notice}</span>
        </div>
      )}
      {errorMessage && (
        <div
          role="alert"
          className="p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-[#DC2626] flex items-center gap-2 print:hidden"
        >
          <ShieldAlert className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{errorMessage}</span>
        </div>
      )}

      {/* Pullable Governance Report Cards */}
      <section className="grid grid-cols-1 lg:grid-cols-3 gap-4 print:hidden">
        {/* Card 1: Immutable Audit Trail */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#0F172A]">
                Immutable Audit Trail Report
              </span>
              <span className="font-mono tabular-nums text-slate-500">
                {filteredLogs.length} events
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Exports the currently filtered chronological ledger of logins, approvals, role
              grants, runs, finding reviews, and report pulls.
            </p>
          </div>
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={pullBusy !== null}
              onClick={() => void handlePull('audit_trail', 'csv')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pull CSV</span>
            </button>
            <button
              type="button"
              disabled={pullBusy !== null}
              onClick={() => void handlePull('audit_trail', 'json')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pull JSON</span>
            </button>
          </div>
        </div>

        {/* Card 2: Clinical Run History */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#0F172A]">
                Clinical Quality Run History
              </span>
              <span className="font-mono tabular-nums text-slate-500">
                {runSnapshots.length} runs
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Persisted Firestore history of clinical trial runs, dataset volumes, High/Med/Low
              flag totals, and human review sign-off completion.
            </p>
          </div>
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={pullBusy !== null}
              onClick={() => void handlePull('run_history', 'csv')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pull CSV</span>
            </button>
            <button
              type="button"
              disabled={pullBusy !== null}
              onClick={() => void handlePull('run_history', 'json')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pull JSON</span>
            </button>
          </div>
        </div>

        {/* Card 3: User Access Roster (Admins & Super Admins) */}
        <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between space-y-4">
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <span className="font-semibold text-[#0F172A]">
                User Access & RBAC Roster
              </span>
              <span className="font-mono tabular-nums text-slate-500">
                {isElevated ? `${users.length} users` : 'Admin only'}
              </span>
            </div>
            <p className="text-xs text-slate-500 leading-relaxed">
              Full access control roster listing each user's verified email, assigned role,
              approval status, approving admin, and governance notes.
            </p>
          </div>
          <div className="flex items-center gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              disabled={!isElevated || pullBusy !== null}
              onClick={() => void handlePull('access_roster', 'csv')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pull CSV</span>
            </button>
            <button
              type="button"
              disabled={!isElevated || pullBusy !== null}
              onClick={() => void handlePull('access_roster', 'json')}
              className="flex-1 inline-flex items-center justify-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-40 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
            >
              <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Pull JSON</span>
            </button>
          </div>
        </div>
      </section>

      {/* Persisted Clinical Run History Table */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-4 border-b border-slate-200 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <History className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
            <h2 className="text-sm font-semibold text-[#0F172A]">
              Persisted Clinical Quality Run History ({runSnapshots.length})
            </h2>
          </div>
          <span className="text-xs font-mono text-slate-500">
            Stored in Cloud Firestore
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">Run ID & Dataset</th>
                <th className="py-2.5 px-4">Executed By</th>
                <th className="py-2.5 px-4">Volume</th>
                <th className="py-2.5 px-4">Flags (H/M/L)</th>
                <th className="py-2.5 px-4">Review Progress</th>
                <th className="py-2.5 px-4 text-right">Recorded</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200">
              {runSnapshots.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 px-4 text-center text-slate-500">
                    No persisted analysis runs yet. Run an analysis in Upload & Ingest to save
                    a permanent run snapshot.
                  </td>
                </tr>
              ) : (
                runSnapshots.map((r) => (
                  <tr key={r.runId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4">
                      <div className="font-mono font-semibold text-[#0F172A]">
                        {r.runId}
                      </div>
                      <div className="text-[11px] text-slate-500 truncate max-w-xs">
                        {r.sourceLabel}
                      </div>
                    </td>
                    <td className="py-3 px-4 font-mono text-[11px] text-slate-600">
                      {r.createdByEmail}
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-600 whitespace-nowrap">
                      {r.subjectsCount} subj · {r.labsCount} labs · {r.adverseEventsCount} AEs
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums whitespace-nowrap">
                      <span className="font-semibold text-[#0F172A]">{r.potentialFlags}</span>{' '}
                      <span className="text-[#DC2626]">({r.highPriority}H</span> /{' '}
                      <span className="text-[#D97706]">{r.mediumPriority}M</span> /{' '}
                      <span className="text-[#2563EB]">{r.lowPriority}L)</span>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-nums text-slate-700 whitespace-nowrap">
                      {r.reviewedCount}/{r.potentialFlags} ({r.confirmedCount} Conf ·{' '}
                      {r.needsFollowUpCount} FU)
                    </td>
                    <td className="py-3 px-4 text-right font-mono text-[11px] text-slate-500 whitespace-nowrap">
                      {formatAuditTime(r.createdAtIso)}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>

      {/* Immutable Audit Trail Explorer */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-4 border-b border-slate-200 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Lock className="w-4 h-4 text-[#0F172A]" aria-hidden="true" />
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Immutable Governance Audit Ledger ({filteredLogs.length})
              </h2>
            </div>
            <span className="text-[11px] font-mono text-slate-500">
              Append-only · Edits & deletions permanently blocked in Firestore Rules
            </span>
          </div>

          <div className="flex flex-col md:flex-row md:items-center gap-3 print:hidden">
            <div className="relative flex-1">
              <Search
                className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search actor email, target ID, log ID, or summary..."
                className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0D9488]"
              />
            </div>

            <select
              aria-label="Filter by audit action"
              value={actionFilter}
              onChange={(e) =>
                setActionFilter(e.target.value as 'ALL' | AuditActionType)
              }
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:border-[#0D9488]"
            >
              {ACTION_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>

            <select
              aria-label="Filter by actor role"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:border-[#0D9488]"
            >
              <option value="ALL">All actor roles</option>
              <option value="super_admin">Super Admin</option>
              <option value="admin">Admin</option>
              <option value="reviewer">Clinical Reviewer</option>
              <option value="pending">Pending User</option>
            </select>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-2.5 px-4">Timestamp</th>
                <th className="py-2.5 px-4">Action</th>
                <th className="py-2.5 px-4">Actor</th>
                <th className="py-2.5 px-4">Target</th>
                <th className="py-2.5 px-4">Summary & Governance Context</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 align-top">
              {filteredLogs.length === 0 ? (
                <tr>
                  <td colSpan={5} className="py-10 px-4 text-center text-slate-500">
                    No audit trail entries match the active filters.
                  </td>
                </tr>
              ) : (
                filteredLogs.map((entry) => (
                  <tr key={entry.logId} className="hover:bg-slate-50/70">
                    <td className="py-3 px-4 font-mono text-[11px] tabular-nums text-slate-500 whitespace-nowrap">
                      <div>{formatAuditTime(entry.createdAtIso)}</div>
                      <div className="text-[10px] text-slate-400">{entry.logId}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap font-mono text-[11px]">
                      <span className={actionColorClass(entry.action)}>
                        {entry.action}
                      </span>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono text-[11px] text-[#0F172A]">
                        {entry.actorEmail}
                      </div>
                      <div className="text-[11px] text-slate-500">{entry.actorRole}</div>
                    </td>
                    <td className="py-3 px-4 whitespace-nowrap">
                      <div className="font-mono text-[11px] text-slate-800">
                        {entry.targetLabel}
                      </div>
                      <div className="text-[10px] font-mono text-slate-400">
                        {entry.targetType} · {entry.targetId}
                      </div>
                    </td>
                    <td className="py-3 px-4 max-w-md space-y-0.5">
                      <div className="text-slate-800 leading-relaxed">
                        {entry.summary}
                      </div>
                      {entry.metadataText && (
                        <div className="font-mono text-[11px] text-slate-500">
                          {entry.metadataText}
                        </div>
                      )}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}

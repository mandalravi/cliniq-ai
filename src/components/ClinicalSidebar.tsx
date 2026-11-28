/**
 * Left Role-Aware Workspace Navigation Sidebar for ClinIQ AI.
 *
 * Feature Overview:
 * Organizes the ClinIQ AI workspace into two crisp operational groups inside a 260px
 * persistent sidebar (drawer on mobile):
 *   1. **Clinical QA Workflow**: `Upload & Ingest`, `Quality Dashboard`, `Findings Queue`,
 *      and `Review Report`.
 *   2. **Governance & Docs**: `Admin & Approvals` (visible strictly to `Admin` and
 *      `Super Admin` with live pending-approval counter), `Audit & Pull Reports`, and
 *      `BRD / TRD / Manual`.
 * Displays live run progress telemetry and the authenticated user's verified role and
 * Sign Out control.
 *
 * Use Cases:
 * 1. Role-Aware Navigation: Exposing the Admin Approval Console cleanly to Admins and
 *    Super Admins while keeping Clinical Reviewers focused on QA and their own audit trail.
 * 2. Live Queue Awareness: Highlighting pending access approvals and reviewed flag counts.
 */

import {
  BookOpen,
  ClipboardList,
  FileSpreadsheet,
  Film,
  FlaskConical,
  LayoutDashboard,
  ListFilter,
  LogOut,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import type { ComponentType } from 'react';
import type { AnalysisRun } from '../../server/types/clinicalTypes';
import { APP_CONFIG } from '../config/appConfig';
import { WorkspaceRole, type WorkspaceUserDoc } from '../types/governanceTypes';
import { logFunctionCall } from '../utils/logger';
import type { WorkspaceView } from './ClinicalTopBar';

interface ClinicalSidebarProps {
  activeView: WorkspaceView;
  onSelectView: (view: WorkspaceView) => void;
  activeRun: AnalysisRun | null;
  currentUser: WorkspaceUserDoc;
  pendingApprovalCount: number;
  auditLogCount: number;
  onSignOut: () => void;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface SidebarItem {
  id: WorkspaceView;
  label: string;
  meta?: string;
  highlightMeta?: boolean;
  disabled?: boolean;
  icon: ComponentType<{ className?: string }>;
}

/**
 * Renders the role-aware clinical & governance navigation sidebar.
 *
 * @param props - Navigation state, active run, current user profile, live counts, and handlers.
 * @returns Persistent desktop sidebar and slide-over mobile drawer.
 */
export function ClinicalSidebar({
  activeView,
  onSelectView,
  activeRun,
  currentUser,
  pendingApprovalCount,
  auditLogCount,
  onSignOut,
  mobileOpen,
  onCloseMobile,
}: ClinicalSidebarProps) {
  const hasRun = Boolean(activeRun);
  const isElevated =
    currentUser.role === WorkspaceRole.SuperAdmin ||
    currentUser.role === WorkspaceRole.Admin;

  const clinicalItems: SidebarItem[] = [
    {
      id: 'upload',
      label: 'Upload & Ingest',
      meta: hasRun ? 'Ready' : 'Start',
      icon: Upload,
    },
    {
      id: 'workbench',
      label: 'Trial Data Workbench',
      meta: '4 artifacts',
      icon: FlaskConical,
    },
    {
      id: 'dashboard',
      label: 'Quality Dashboard',
      meta: activeRun ? `${activeRun.kpis.potential_flags} flags` : '—',
      disabled: !hasRun,
      icon: LayoutDashboard,
    },
    {
      id: 'findings',
      label: 'Findings Queue',
      meta: activeRun
        ? `${activeRun.kpis.reviewed_count}/${activeRun.kpis.potential_flags}`
        : '—',
      disabled: !hasRun,
      icon: ListFilter,
    },
    {
      id: 'report',
      label: 'Review Report',
      meta: hasRun ? 'CSV / PDF' : '—',
      disabled: !hasRun,
      icon: FileSpreadsheet,
    },
  ];

  const governanceItems: SidebarItem[] = [
    ...(isElevated
      ? [
          {
            id: 'admin' as WorkspaceView,
            label: 'Admin & Approvals',
            meta:
              pendingApprovalCount > 0
                ? `${pendingApprovalCount} pending`
                : 'Synced',
            highlightMeta: pendingApprovalCount > 0,
            icon: ShieldCheck,
          },
        ]
      : []),
    {
      id: 'audit',
      label: 'Audit & Pull Reports',
      meta: `${auditLogCount}`,
      icon: ClipboardList,
    },
    {
      id: 'video',
      label: 'Demo Video',
      meta: '1080p MP4',
      icon: Film,
    },
    {
      id: 'docs',
      label: 'BRD / TRD / Manual',
      meta: 'Docs',
      icon: BookOpen,
    },
  ];

  /**
   * Selects a workspace view and dismisses the mobile drawer.
   *
   * @param view - Target `WorkspaceView`.
   */
  const handleSelect = (view: WorkspaceView) => {
    logFunctionCall('ClinicalSidebar.handleSelect', { view });
    onSelectView(view);
    onCloseMobile();
  };

  /**
   * Renders a group of navigation items cleanly.
   *
   * @param items - Sidebar items array.
   * @returns Button list JSX.
   */
  const renderNavGroup = (items: SidebarItem[]) =>
    items.map((item) => {
      const Icon = item.icon;
      const isActive = activeView === item.id;
      return (
        <button
          key={item.id}
          type="button"
          disabled={item.disabled}
          onClick={() => handleSelect(item.id)}
          aria-current={isActive ? 'page' : undefined}
          className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm rounded-md transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-[#0D9488] ${
            item.disabled
              ? 'text-slate-300 cursor-not-allowed'
              : isActive
                ? 'bg-[#0F172A] text-white font-medium cursor-pointer'
                : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900 cursor-pointer'
          }`}
        >
          <span className="flex items-center gap-2.5 min-w-0">
            <Icon
              className={`w-4 h-4 shrink-0 ${
                item.disabled
                  ? 'text-slate-300'
                  : isActive
                    ? 'text-teal-300'
                    : 'text-slate-400'
              }`}
            />
            <span className="truncate whitespace-nowrap">{item.label}</span>
          </span>
          {item.meta && (
            <span
              className={`text-xs font-mono tabular-nums whitespace-nowrap shrink-0 ${
                item.disabled
                  ? 'text-slate-300'
                  : isActive
                    ? 'text-teal-200'
                    : item.highlightMeta
                      ? 'text-[#D97706] font-semibold'
                      : 'text-slate-400'
              }`}
            >
              {item.meta}
            </span>
          )}
        </button>
      );
    });

  const roleDisplay = APP_CONFIG.governance.roleLabels[currentUser.role];

  const rail = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-[260px]">
      <div className="px-5 py-5 border-b border-slate-200 flex items-center justify-between">
        <div>
          <div className="text-base font-bold tracking-tight text-[#0F172A]">
            ClinIQ AI
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            Clinical Trial Data Quality
          </div>
        </div>
        <button
          type="button"
          onClick={onCloseMobile}
          aria-label="Close navigation menu"
          className="lg:hidden inline-flex items-center justify-center w-9 h-9 text-slate-500 hover:text-slate-900 rounded-md"
        >
          <X className="w-4 h-4" aria-hidden="true" />
        </button>
      </div>

      <nav
        aria-label="Clinical and governance navigation"
        className="flex-1 px-3 py-4 space-y-5 overflow-y-auto"
      >
        <div className="space-y-1">
          <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Clinical QA Workflow
          </div>
          {renderNavGroup(clinicalItems)}
        </div>

        <div className="space-y-1 pt-3 border-t border-slate-100">
          <div className="px-3 pb-1 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
            Governance & Docs
          </div>
          {renderNavGroup(governanceItems)}
        </div>
      </nav>

      {activeRun && (
        <div className="px-5 py-3.5 border-t border-slate-200 bg-slate-50/70 text-xs space-y-1.5">
          <div className="flex items-center justify-between text-slate-500">
            <span>High priority</span>
            <span className="font-mono tabular-nums font-semibold text-[#DC2626]">
              {activeRun.kpis.high_priority}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-500">
            <span>Reviewed</span>
            <span className="font-mono tabular-nums font-medium text-[#0F172A]">
              {activeRun.kpis.reviewed_count} / {activeRun.kpis.potential_flags}
            </span>
          </div>
          <div className="flex items-center justify-between text-slate-500">
            <span>Cache hits</span>
            <span className="font-mono tabular-nums text-slate-700">
              {activeRun.kpis.cache_hits}
            </span>
          </div>
        </div>
      )}

      <div className="px-5 py-4 border-t border-slate-200 space-y-2.5">
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[#0F172A] truncate">
            {currentUser.displayName}
          </div>
          <div className="text-[11px] text-[#0D9488] font-medium truncate">
            {roleDisplay}
          </div>
          <div className="text-[11px] font-mono text-slate-500 truncate">
            {currentUser.email}
          </div>
        </div>
        <button
          type="button"
          onClick={() => {
            logFunctionCall('ClinicalSidebar.onSignOut', {
              email: currentUser.email,
            });
            onSignOut();
          }}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-600 hover:text-[#0F172A] transition-colors cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          <span>Sign out</span>
        </button>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 sticky top-[88px] h-[calc(100vh-88px)] print:hidden">
        {rail}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex print:hidden">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{rail}</div>
        </div>
      )}
    </>
  );
}

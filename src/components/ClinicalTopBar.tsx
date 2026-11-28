/**
 * Persistent Clinical Prototype Banner & Top Workspace Header Bar.
 *
 * Feature Overview:
 * Enforces the mandatory top guardrail notice on every screen
 * ("Concept prototype - synthetic data only. Not for clinical decision-making.") and
 * follows the SaaS Top Bar contract: contextual breadcrumb navigation with role context
 * on the left and a single high-intent primary CTA on the right (`Export CSV` when an
 * active run exists, otherwise `Upload Data`).
 *
 * Use Cases:
 * 1. Regulatory Safety Visibility: Permanently reminding reviewers that only synthetic
 *    trial tables are processed and outputs are not for clinical decision-making.
 * 2. Quick Report Export: Providing single-click CSV download from anywhere in the app.
 */

import { Download, Menu, Upload } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { logFunctionCall } from '../utils/logger';

export type WorkspaceView =
  | 'upload'
  | 'workbench'
  | 'dashboard'
  | 'findings'
  | 'report'
  | 'admin'
  | 'audit'
  | 'video'
  | 'docs';

interface ClinicalTopBarProps {
  activeView: WorkspaceView;
  activeRunId: string | null;
  roleLabel: string;
  onExportCsv: () => void;
  onNavigateUpload: () => void;
  onOpenMobileNav: () => void;
}

const VIEW_LABELS: Record<WorkspaceView, string> = {
  upload: 'Upload & PII Guardrail',
  workbench: 'Trial Data Workbench',
  dashboard: 'Quality Dashboard',
  findings: 'Findings Queue',
  report: 'Review Report',
  admin: 'Admin & Approvals',
  audit: 'Audit Trail & Pull Reports',
  video: 'Product Demo Video (.mp4)',
  docs: 'BRD, TRD & User Manual',
};

/**
 * Renders the persistent prototype notice strip and contextual top workspace bar.
 *
 * @param props - Active view, optional active run ID, role label, and action callbacks.
 * @returns Sticky top header element.
 */
export function ClinicalTopBar({
  activeView,
  activeRunId,
  roleLabel,
  onExportCsv,
  onNavigateUpload,
  onOpenMobileNav,
}: ClinicalTopBarProps) {
  /**
   * Handles primary right-hand action button click.
   */
  const handlePrimaryAction = () => {
    logFunctionCall('ClinicalTopBar.handlePrimaryAction', {
      activeView,
      hasRun: Boolean(activeRunId),
    });
    if (activeRunId) {
      onExportCsv();
    } else {
      onNavigateUpload();
    }
  };

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200 print:hidden">
      <div className="bg-[#0F172A] text-slate-200 px-4 sm:px-6 py-1.5 text-xs tracking-wide text-center">
        {APP_CONFIG.guardrails.conceptNotice}
      </div>

      <div className="flex items-center justify-between gap-4 px-4 sm:px-6 h-14">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileNav}
            aria-label="Open workspace navigation"
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 -ml-2 text-slate-600 hover:text-slate-900 rounded-md focus-visible:outline-2 focus-visible:outline-[#0D9488]"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>

          <nav
            aria-label="Workspace breadcrumb"
            className="flex items-center gap-2 text-sm min-w-0 truncate"
          >
            <span className="font-semibold text-[#0F172A] whitespace-nowrap shrink-0">
              ClinIQ AI
            </span>
            <span className="text-slate-400 shrink-0" aria-hidden="true">
              /
            </span>
            <span className="font-medium text-slate-900 truncate">
              {VIEW_LABELS[activeView]}
            </span>
            <span className="hidden sm:inline text-slate-300 shrink-0" aria-hidden="true">
              ·
            </span>
            <span className="hidden sm:inline text-xs font-mono text-[#0D9488] whitespace-nowrap shrink-0">
              {roleLabel}
            </span>
            {activeRunId && (
              <>
                <span className="hidden md:inline text-slate-300 shrink-0" aria-hidden="true">
                  ·
                </span>
                <span className="hidden md:inline font-mono text-xs text-slate-500 whitespace-nowrap shrink-0">
                  {activeRunId}
                </span>
              </>
            )}
          </nav>
        </div>

        <button
          type="button"
          onClick={handlePrimaryAction}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D9488]"
        >
          {activeRunId ? (
            <>
              <Download className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Export CSV</span>
            </>
          ) : (
            <>
              <Upload className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Upload Data</span>
            </>
          )}
        </button>
      </div>
    </header>
  );
}

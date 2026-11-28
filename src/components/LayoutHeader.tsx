/**
 * Top Workspace Header & Persistent Clinical Concept Notice Banner.
 *
 * Feature Overview:
 * Renders the persistent top clinical guardrail banner mandated by Sprint 4.1 of the
 * ClinIQ AI Implementation Plan alongside the single-row workspace header bar. Follows
 * the SaaS Top Bar contract: contextual breadcrumb navigation on the left and a single
 * high-intent primary action button (`Export Markdown`) on the right.
 *
 * Use Cases:
 * 1. Guardrail Visibility: Keeps the synthetic-data concept notice visible across every
 *    documentation section while staying compact to satisfy mobile sticky height limits.
 * 2. Contextual Orientation: Shows the active section breadcrumb (`ClinIQ AI / Documentation / ...`).
 * 3. Instant Documentation Export: Triggers immediate download of `PROJECT_STRUCTURE.md`
 *    from any view in the portal.
 */

import { Download, Menu } from 'lucide-react';
import { APP_CONFIG } from '../config/appConfig';
import { DocSection } from '../types/projectDocs';
import { logFunctionCall } from '../utils/logger';

interface LayoutHeaderProps {
  activeSection: DocSection;
  onExportMarkdown: () => void;
  onOpenMobileMenu: () => void;
}

const SECTION_LABELS: Record<DocSection, string> = {
  [DocSection.Structure]: 'Repository Structure',
  [DocSection.Architecture]: 'System Architecture',
  [DocSection.Detection]: 'Rules & Ground Truth',
  [DocSection.InfraApi]: 'BigQuery, Infra & API',
  [DocSection.Sprints]: '4-Sprint Build Plan',
  [DocSection.Markdown]: 'Markdown Documentation',
};

/**
 * Renders the top prototype notice banner and contextual workspace header bar.
 *
 * @param props - Active section enum, Markdown export handler, and mobile menu toggle.
 * @returns Header element with notice strip and 3-part breadcrumb/action bar.
 */
export function LayoutHeader({
  activeSection,
  onExportMarkdown,
  onOpenMobileMenu,
}: LayoutHeaderProps) {
  /**
   * Handles the primary Export Markdown CTA click with INFO logging.
   */
  const handleExportClick = () => {
    logFunctionCall('LayoutHeader.handleExportClick', { activeSection });
    onExportMarkdown();
  };

  /**
   * Opens the responsive sidebar drawer on smaller screens.
   */
  const handleMenuClick = () => {
    logFunctionCall('LayoutHeader.handleMenuClick', {});
    onOpenMobileMenu();
  };

  return (
    <header className="sticky top-0 z-30 bg-white border-b border-slate-200">
      <div className="bg-[#0F172A] text-slate-200 px-4 sm:px-6 py-1.5 text-xs tracking-wide text-center">
        {APP_CONFIG.guardrails.conceptNotice}
      </div>
      <div className="flex items-center justify-between gap-4 px-4 sm:px-6 h-14">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={handleMenuClick}
            aria-label="Open navigation menu"
            className="lg:hidden inline-flex items-center justify-center w-10 h-10 -ml-2 text-slate-600 hover:text-slate-900 rounded-md focus-visible:outline-2 focus-visible:outline-[#0D9488]"
          >
            <Menu className="w-5 h-5" aria-hidden="true" />
          </button>
          <nav
            aria-label="Breadcrumb"
            className="flex items-center gap-2 text-sm min-w-0 truncate"
          >
            <span className="font-semibold text-[#0F172A] whitespace-nowrap shrink-0">
              {APP_CONFIG.app.name}
            </span>
            <span className="text-slate-400 shrink-0" aria-hidden="true">
              /
            </span>
            <span className="hidden sm:inline text-slate-500 whitespace-nowrap shrink-0">
              Documentation
            </span>
            <span className="hidden sm:inline text-slate-400 shrink-0" aria-hidden="true">
              /
            </span>
            <span className="font-medium text-slate-900 truncate">
              {SECTION_LABELS[activeSection]}
            </span>
          </nav>
        </div>

        <button
          type="button"
          onClick={handleExportClick}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 rounded-md transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0D9488] cursor-pointer"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Export Markdown</span>
        </button>
      </div>
    </header>
  );
}

/**
 * Left Workspace Navigation Sidebar for ClinIQ AI Project Documentation.
 *
 * Feature Overview:
 * Provides a persistent 260px desktop navigation rail (and slide-over mobile drawer)
 * for switching between all 6 documentation sections: Repository Structure, System
 * Architecture, Rules & Ground Truth, BigQuery/Infra & API, 4-Sprint Build Plan, and
 * Markdown Documentation. Also summarizes high-level structural counts using crisp
 * unboxed tabular numerals.
 *
 * Use Cases:
 * 1. Primary Section Switching: Moves cleanly across documentation modules with
 *    zero-latency state transitions.
 * 2. Quick Structural Telemetry: Shows verified repository counts (files, directories,
 *    ground-truth flags, BigQuery objects) derived directly from the source plan.
 */

import {
  Database,
  FileCode2,
  FileText,
  FolderTree,
  ListChecks,
  Network,
  ShieldCheck,
  X,
} from 'lucide-react';
import type { ComponentType } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import { DocSection } from '../types/projectDocs';
import { logFunctionCall } from '../utils/logger';

interface SidebarNavProps {
  activeSection: DocSection;
  onSelectSection: (section: DocSection) => void;
  fileCount: number;
  directoryCount: number;
  completedChecklistCount: number;
  totalChecklistCount: number;
  mobileOpen: boolean;
  onCloseMobile: () => void;
}

interface NavItemConfig {
  id: DocSection;
  label: string;
  meta: string;
  icon: ComponentType<{ className?: string }>;
}

/**
 * Renders the sidebar navigation rail for desktop and overlay drawer for mobile viewports.
 *
 * @param props - Active section, navigation callback, repository counts, and mobile state.
 * @returns Sidebar navigation layout.
 */
export function SidebarNav({
  activeSection,
  onSelectSection,
  fileCount,
  directoryCount,
  completedChecklistCount,
  totalChecklistCount,
  mobileOpen,
  onCloseMobile,
}: SidebarNavProps) {
  const navItems: NavItemConfig[] = [
    {
      id: DocSection.Structure,
      label: 'Repository Structure',
      meta: `${fileCount} files`,
      icon: FolderTree,
    },
    {
      id: DocSection.Architecture,
      label: 'System Architecture',
      meta: '6 stages',
      icon: Network,
    },
    {
      id: DocSection.Detection,
      label: 'Rules & Ground Truth',
      meta: '12 flags',
      icon: ShieldCheck,
    },
    {
      id: DocSection.InfraApi,
      label: 'BigQuery, Infra & API',
      meta: '10 BQ · 5 APIs',
      icon: Database,
    },
    {
      id: DocSection.Sprints,
      label: '4-Sprint Build Plan',
      meta: `${completedChecklistCount}/${totalChecklistCount}`,
      icon: ListChecks,
    },
    {
      id: DocSection.Markdown,
      label: 'Markdown Export',
      meta: 'MD & Source',
      icon: FileText,
    },
  ];

  /**
   * Handles sidebar section click, logs navigation, and closes mobile drawer.
   *
   * @param section - Target documentation section.
   */
  const handleSelect = (section: DocSection) => {
    logFunctionCall('SidebarNav.handleSelect', { section });
    onSelectSection(section);
    onCloseMobile();
  };

  const sidebarContent = (
    <div className="flex flex-col h-full bg-white border-r border-slate-200 w-[264px]">
      <div className="px-5 py-5 border-b border-slate-200 flex items-center justify-between">
        <div>
          <div className="text-base font-bold tracking-tight text-[#0F172A] font-display">
            {APP_CONFIG.app.name}
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {APP_CONFIG.app.subtitle}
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

      <nav aria-label="Documentation sections" className="flex-1 px-3 py-4 space-y-1 overflow-y-auto">
        {navItems.map((item) => {
          const Icon = item.icon;
          const isActive = activeSection === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => handleSelect(item.id)}
              aria-current={isActive ? 'page' : undefined}
              className={`w-full flex items-center justify-between gap-2 px-3 py-2.5 text-sm rounded-md transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0D9488] ${
                isActive
                  ? 'bg-slate-900 text-white font-medium'
                  : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              <span className="flex items-center gap-2.5 min-w-0">
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive ? 'text-teal-300' : 'text-slate-400'
                  }`}
                />
                <span className="truncate whitespace-nowrap">{item.label}</span>
              </span>
              <span
                className={`text-xs font-mono tabular-nums whitespace-nowrap shrink-0 ${
                  isActive ? 'text-slate-300' : 'text-slate-400'
                }`}
              >
                {item.meta}
              </span>
            </button>
          );
        })}
      </nav>

      <div className="px-5 py-4 border-t border-slate-200 text-xs text-slate-500 space-y-2">
        <div className="flex items-center justify-between">
          <span>Directories / Files</span>
          <span className="font-mono tabular-nums text-slate-800">
            {directoryCount} / {fileCount}
          </span>
        </div>
        <div className="flex items-center justify-between">
          <span>Sample Dataset</span>
          <span className="font-mono tabular-nums text-slate-800">
            {APP_CONFIG.syntheticDataset.subjectCount} subj · {APP_CONFIG.syntheticDataset.labRecordCount} labs
          </span>
        </div>
        <div className="pt-2 border-t border-slate-100 flex items-center gap-1.5 text-slate-500">
          <FileCode2 className="w-3.5 h-3.5 shrink-0 text-slate-400" aria-hidden="true" />
          <span className="truncate font-mono text-[11px]" title={APP_CONFIG.app.sourcePlanFilename}>
            {APP_CONFIG.app.sourcePlanFilename}
          </span>
        </div>
      </div>
    </div>
  );

  return (
    <>
      <aside className="hidden lg:block shrink-0 sticky top-[88px] h-[calc(100vh-88px)]">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-40 lg:hidden flex">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={onCloseMobile}
            aria-hidden="true"
          />
          <div className="relative z-50 h-full">{sidebarContent}</div>
        </div>
      )}
    </>
  );
}

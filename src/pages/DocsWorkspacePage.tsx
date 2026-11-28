/**
 * Embedded Architecture & Project Structure Documentation Workspace.
 *
 * Feature Overview:
 * Preserves all six interactive project documentation modules generated from
 * `IMPLEMENTATION_PLAN_a8cbf8ba.md` (`Repository Structure`, `System Architecture`,
 * `Rules & Ground Truth`, `BigQuery, Infra & API`, `4-Sprint Build Plan`, and
 * `Markdown Export`) inside a clean horizontal sub-navigation view reachable from
 * the `Architecture & Docs` item in the main ClinIQ AI sidebar.
 *
 * Use Cases:
 * 1. Engineering Reference: Inspecting the 4-sprint blueprint, 12 planted ground-truth
 *    flags, BigQuery schemas, and Gemini 4 pipeline constraints without leaving the app.
 * 2. Documentation Export: Compiling and downloading `PROJECT_STRUCTURE.md` on demand.
 */

import { Download } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { ArchitectureView } from '../components/ArchitectureView';
import { DetectionCatalogView } from '../components/DetectionCatalogView';
import { InfraAndApiView } from '../components/InfraAndApiView';
import { MarkdownExportView } from '../components/MarkdownExportView';
import { SprintRoadmapView } from '../components/SprintRoadmapView';
import { StructureOverviewView } from '../components/StructureOverviewView';
import { PROJECT_TREE_DATA } from '../data/projectTreeData';
import { useChecklistProgress } from '../hooks/useChecklistProgress';
import { DocSection, ProjectFileNode } from '../types/projectDocs';
import { logFunctionCall } from '../utils/logger';
import {
  downloadMarkdownFile,
  generateProjectStructureMarkdown,
} from '../utils/markdownGenerator';
import { countTreeNodes, findNodeByPath } from '../utils/treeHelpers';

const DOC_TABS: Array<{ id: DocSection; label: string }> = [
  { id: DocSection.Structure, label: 'Repository Structure' },
  { id: DocSection.Architecture, label: 'System Architecture' },
  { id: DocSection.Detection, label: 'Rules & Ground Truth' },
  { id: DocSection.InfraApi, label: 'BigQuery, Infra & API' },
  { id: DocSection.Sprints, label: '4-Sprint Build Plan' },
  { id: DocSection.Markdown, label: 'Markdown Export' },
];

/**
 * Renders the tabbed Architecture & Project Structure reference view.
 *
 * @returns Embedded documentation workspace with sub-navigation tabs.
 */
export function DocsWorkspacePage() {
  const [activeSection, setActiveSection] = useState<DocSection>(
    DocSection.Structure,
  );
  const [selectedNode, setSelectedNode] = useState<ProjectFileNode>(
    () =>
      findNodeByPath(PROJECT_TREE_DATA, 'backend/app/services/explain.py') ??
      PROJECT_TREE_DATA[0],
  );

  const { checkedMap, toggleItem, resetChecklist } = useChecklistProgress();
  const treeCounts = useMemo(() => countTreeNodes(PROJECT_TREE_DATA), []);
  const generatedMarkdown = useMemo(() => generateProjectStructureMarkdown(), []);

  /**
   * Jumps to a specific file node inside the Repository Structure tab.
   *
   * @param path - Relative path in the ClinIQ AI repository tree.
   */
  const handleJumpToFile = useCallback((path: string) => {
    logFunctionCall('DocsWorkspacePage.handleJumpToFile', { path });
    const match = findNodeByPath(PROJECT_TREE_DATA, path);
    if (match) {
      setSelectedNode(match);
      setActiveSection(DocSection.Structure);
      window.scrollTo({ top: 0, behavior: 'smooth' });
    }
  }, []);

  /**
   * Updates the selected tree node inside the file explorer.
   *
   * @param node - Selected `ProjectFileNode`.
   */
  const handleSelectNode = useCallback((node: ProjectFileNode) => {
    logFunctionCall('DocsWorkspacePage.handleSelectNode', { path: node.path });
    setSelectedNode(node);
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Architecture & Project Structure Docs
          </h1>
          <p className="text-xs text-slate-500">
            Interactive reference blueprint generated from IMPLEMENTATION_PLAN.md.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            logFunctionCall('DocsWorkspacePage.downloadMarkdown', {});
            downloadMarkdownFile(generatedMarkdown);
          }}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer self-start sm:self-auto"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Download PROJECT_STRUCTURE.md</span>
        </button>
      </div>

      <nav
        aria-label="Documentation sections"
        className="flex flex-wrap items-center gap-1 border-b border-slate-200 pb-2"
      >
        {DOC_TABS.map((tab) => {
          const active = activeSection === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                logFunctionCall('DocsWorkspacePage.selectTab', { tab: tab.id });
                setActiveSection(tab.id);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F172A] text-white'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>

      {activeSection === DocSection.Structure && (
        <StructureOverviewView
          tree={PROJECT_TREE_DATA}
          selectedNode={selectedNode}
          directoryCount={treeCounts.directories}
          fileCount={treeCounts.files}
          onSelectNode={handleSelectNode}
          onJumpToPath={handleJumpToFile}
        />
      )}

      {activeSection === DocSection.Architecture && (
        <ArchitectureView onJumpToFile={handleJumpToFile} />
      )}

      {activeSection === DocSection.Detection && (
        <DetectionCatalogView onJumpToFile={handleJumpToFile} />
      )}

      {activeSection === DocSection.InfraApi && (
        <InfraAndApiView onJumpToFile={handleJumpToFile} />
      )}

      {activeSection === DocSection.Sprints && (
        <SprintRoadmapView
          checkedMap={checkedMap}
          onToggleChecklistItem={toggleItem}
          onResetChecklist={resetChecklist}
          onJumpToFile={handleJumpToFile}
        />
      )}

      {activeSection === DocSection.Markdown && (
        <MarkdownExportView generatedMarkdown={generatedMarkdown} />
      )}
    </div>
  );
}

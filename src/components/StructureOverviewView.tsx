/**
 * Repository Structure Workspace View (KPI Strip + File Tree + Detail Inspector).
 *
 * Feature Overview:
 * Serves as the primary entry screen of the ClinIQ AI Project Structure Documentation
 * portal. Presents a concise 4-metric overview strip derived from the parsed repository
 * tree and synthetic trial plan, paired with an asymmetric desktop 2-column split:
 * `FileTreeExplorer` on the left and `FileDetailInspector` on the right, plus an inline
 * ASCII directory tree preview drawer for quick copying into READMEs.
 *
 * Use Cases:
 * 1. Immediate Orientation: Seeing total documented directories, files, sprints, and
 *    planted ground-truth checks at a glance.
 * 2. Interactive File Inspection: Navigating every ClinIQ AI folder and source module
 *    without leaving the viewport.
 * 3. ASCII Tree Copy: Copying a clean text tree representation of the full monorepo.
 */

import { Check, Copy, TerminalSquare } from 'lucide-react';
import { useMemo, useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import { ProjectFileNode } from '../types/projectDocs';
import { logFunctionCall } from '../utils/logger';
import { copyTextToClipboard } from '../utils/markdownGenerator';
import { renderAsciiTree } from '../utils/treeHelpers';
import { FileDetailInspector } from './FileDetailInspector';
import { FileTreeExplorer } from './FileTreeExplorer';

interface StructureOverviewViewProps {
  tree: ProjectFileNode[];
  selectedNode: ProjectFileNode;
  directoryCount: number;
  fileCount: number;
  onSelectNode: (node: ProjectFileNode) => void;
  onJumpToPath: (path: string) => void;
}

/**
 * Renders the primary Repository Structure documentation view.
 *
 * @param props - Repository tree, active node, counts, and selection/jump handlers.
 * @returns Repository Structure view with overview metrics and split tree/detail layout.
 */
export function StructureOverviewView({
  tree,
  selectedNode,
  directoryCount,
  fileCount,
  onSelectNode,
  onJumpToPath,
}: StructureOverviewViewProps) {
  const [showAsciiTree, setShowAsciiTree] = useState(false);
  const [copiedAscii, setCopiedAscii] = useState(false);

  const asciiTree = useMemo(() => renderAsciiTree(tree), [tree]);

  /**
   * Copies the ASCII directory tree diagram to clipboard.
   */
  const handleCopyAscii = async () => {
    logFunctionCall('StructureOverviewView.handleCopyAscii', {});
    const ok = await copyTextToClipboard(asciiTree, 'ascii-directory-tree');
    if (ok) {
      setCopiedAscii(true);
      window.setTimeout(() => setCopiedAscii(false), 1800);
    }
  };

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            ClinIQ AI Repository Structure
          </h1>
          <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
            Generated directly from{' '}
            <span className="font-mono text-slate-800">
              {APP_CONFIG.app.sourcePlanFilename}
            </span>
            . Inspect every folder, FastAPI service, BigQuery schema, prompt template, test
            suite, and React page across the 4-sprint build plan.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            logFunctionCall('StructureOverviewView.toggleAsciiTree', {
              next: !showAsciiTree,
            });
            setShowAsciiTree((prev) => !prev);
          }}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap"
        >
          <TerminalSquare className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
          <span>{showAsciiTree ? 'Hide ASCII tree' : 'View ASCII tree'}</span>
        </button>
      </section>

      <section
        aria-label="Repository overview metrics"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Documented Structure</div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#0F172A] mt-1">
            {directoryCount} dirs · {fileCount} files
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            Backend, Frontend, Data, Infra, Prompts
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Synthetic Benchmark</div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#0F172A] mt-1">
            {APP_CONFIG.syntheticDataset.totalGroundTruthFlags} ground-truth flags
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            {APP_CONFIG.syntheticDataset.severityBreakdown.high} High ·{' '}
            {APP_CONFIG.syntheticDataset.severityBreakdown.medium} Medium ·{' '}
            {APP_CONFIG.syntheticDataset.severityBreakdown.low} Low
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">Warehouse & API Surface</div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#0F172A] mt-1">
            7 tables · 3 views · 5 APIs
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            BigQuery cliniq dataset & Cloud Run
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-xs text-slate-500">AI Models & Guardrails</div>
          <div className="text-xl font-bold font-mono tabular-nums text-[#0F172A] mt-1">
            4 models · HTTP 422 PII
          </div>
          <div className="text-xs text-slate-500 mt-0.5">
            gemini-decision-1 + Gemini 4 + citation check
          </div>
        </div>
      </section>

      {showAsciiTree && (
        <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-4 py-3 border-b border-slate-200 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-[#0F172A]">
              Monorepo ASCII Tree Diagram
            </span>
            <button
              type="button"
              onClick={handleCopyAscii}
              className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {copiedAscii ? (
                <Check className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedAscii ? 'Copied tree' : 'Copy ASCII tree'}</span>
            </button>
          </div>
          <pre className="p-4 bg-[#0F172A] text-slate-100 text-xs font-mono leading-relaxed overflow-x-auto max-h-[340px]">
            <code>{asciiTree}</code>
          </pre>
        </section>
      )}

      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-5">
          <FileTreeExplorer
            tree={tree}
            selectedNodeId={selectedNode.id}
            onSelectNode={onSelectNode}
          />
        </div>
        <div className="xl:col-span-7">
          <FileDetailInspector
            node={selectedNode}
            onJumpToPath={onJumpToPath}
          />
        </div>
      </div>
    </div>
  );
}

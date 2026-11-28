/**
 * Interactive Repository Directory Tree Explorer with Search, Sprint, and Layer Filters.
 *
 * Feature Overview:
 * Renders the complete ClinIQ AI monorepo directory structure as a keyboard-accessible,
 * collapsible file tree. Engineers can search across paths and descriptions, narrow down
 * files introduced in a specific Sprint (1–4) or architectural layer (Backend, Frontend,
 * Data, Infra, Prompts, Tests), expand/collapse all branches, and select any node to
 * inspect its complete technical documentation in `FileDetailInspector.tsx`.
 *
 * Use Cases:
 * 1. Repository Onboarding: Exploring the exact folder layout of `backend/`, `data/`,
 *    `infra/`, `prompts/`, and `frontend/`.
 * 2. Sprint-Scoped Focus: Filtering down to only Sprint 2 detection files or Sprint 3
 *    Gemini 4 files.
 * 3. Instant Module Lookup: Searching keywords like `gemini-decision-1`, `PT-1048`,
 *    or `422` to locate the responsible file immediately.
 */

import {
  ChevronDown,
  ChevronRight,
  FileCode,
  Folder,
  FolderOpen,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  ProjectFileNode,
  ProjectLayer,
  SprintNumber,
} from '../types/projectDocs';
import { logFunctionCall } from '../utils/logger';
import { filterProjectTree, getAllDirectoryIds } from '../utils/treeHelpers';

interface FileTreeExplorerProps {
  tree: ProjectFileNode[];
  selectedNodeId: string;
  onSelectNode: (node: ProjectFileNode) => void;
}

const SPRINT_OPTIONS: Array<{ value: SprintNumber | 'all'; label: string }> = [
  { value: 'all', label: 'All' },
  { value: 1, label: 'S1' },
  { value: 2, label: 'S2' },
  { value: 3, label: 'S3' },
  { value: 4, label: 'S4' },
];

const LAYER_OPTIONS: Array<ProjectLayer | 'all'> = [
  'all',
  ProjectLayer.Backend,
  ProjectLayer.Frontend,
  ProjectLayer.Data,
  ProjectLayer.Infra,
  ProjectLayer.Prompts,
  ProjectLayer.Tests,
];

/**
 * Renders the searchable, filterable repository file tree sidebar pane.
 *
 * @param props - Full repository tree, currently selected node ID, and selection handler.
 * @returns Interactive file tree explorer panel.
 */
export function FileTreeExplorer({
  tree,
  selectedNodeId,
  onSelectNode,
}: FileTreeExplorerProps) {
  const [query, setQuery] = useState('');
  const [sprintFilter, setSprintFilter] = useState<SprintNumber | 'all'>('all');
  const [layerFilter, setLayerFilter] = useState<ProjectLayer | 'all'>('all');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(getAllDirectoryIds(tree)),
  );

  const filteredTree = useMemo(
    () => filterProjectTree(tree, query, sprintFilter, layerFilter),
    [tree, query, sprintFilter, layerFilter],
  );

  /**
   * Toggles open/closed state for a single directory node.
   *
   * @param nodeId - Directory node ID to toggle.
   */
  const toggleDirectory = (nodeId: string) => {
    logFunctionCall('FileTreeExplorer.toggleDirectory', { nodeId });
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  };

  /**
   * Expands every directory in the repository tree.
   */
  const handleExpandAll = () => {
    logFunctionCall('FileTreeExplorer.handleExpandAll', {});
    setExpandedIds(new Set(getAllDirectoryIds(tree)));
  };

  /**
   * Collapses all directory nodes in the tree.
   */
  const handleCollapseAll = () => {
    logFunctionCall('FileTreeExplorer.handleCollapseAll', {});
    setExpandedIds(new Set());
  };

  /**
   * Resets search query, sprint filter, and layer filter back to defaults.
   */
  const handleResetFilters = () => {
    logFunctionCall('FileTreeExplorer.handleResetFilters', {});
    setQuery('');
    setSprintFilter('all');
    setLayerFilter('all');
    setExpandedIds(new Set(getAllDirectoryIds(tree)));
  };

  /**
   * Handles selecting a file or directory node in the tree.
   *
   * @param node - Clicked `ProjectFileNode`.
   */
  const handleNodeClick = (node: ProjectFileNode) => {
    logFunctionCall('FileTreeExplorer.handleNodeClick', { path: node.path });
    onSelectNode(node);
  };

  /**
   * Recursively renders tree nodes at the specified indentation depth.
   *
   * @param nodes - Current level of tree nodes.
   * @param depth - Nesting depth starting at 0.
   * @returns List of rendered tree row elements.
   */
  const renderNodes = (nodes: ProjectFileNode[], depth = 0) => {
    return nodes.map((node) => {
      const isDir = node.type === 'directory';
      const isExpanded =
        query.trim().length > 0 ||
        sprintFilter !== 'all' ||
        layerFilter !== 'all' ||
        expandedIds.has(node.id);
      const isSelected = node.id === selectedNodeId;

      return (
        <div key={node.id}>
          <div
            style={{ paddingLeft: `${depth * 14 + 8}px` }}
            className={`group flex items-center justify-between gap-2 pr-2.5 py-1.5 text-sm rounded-md transition-colors duration-100 ${
              isSelected
                ? 'bg-teal-50 text-[#0F172A] font-medium'
                : 'text-slate-700 hover:bg-slate-100'
            }`}
          >
            <div className="flex items-center gap-1.5 min-w-0 flex-1">
              {isDir ? (
                <button
                  type="button"
                  onClick={() => toggleDirectory(node.id)}
                  aria-label={`${isExpanded ? 'Collapse' : 'Expand'} ${node.name}`}
                  className="p-0.5 text-slate-400 hover:text-slate-700 shrink-0 cursor-pointer"
                >
                  {isExpanded ? (
                    <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                  ) : (
                    <ChevronRight className="w-3.5 h-3.5" aria-hidden="true" />
                  )}
                </button>
              ) : (
                <span className="w-4.5 shrink-0" aria-hidden="true" />
              )}

              <button
                type="button"
                onClick={() => handleNodeClick(node)}
                className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0D9488] rounded"
              >
                {isDir ? (
                  isExpanded ? (
                    <FolderOpen
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-[#0D9488]' : 'text-slate-500'
                      }`}
                      aria-hidden="true"
                    />
                  ) : (
                    <Folder
                      className={`w-4 h-4 shrink-0 ${
                        isSelected ? 'text-[#0D9488]' : 'text-slate-400'
                      }`}
                      aria-hidden="true"
                    />
                  )
                ) : (
                  <FileCode
                    className={`w-4 h-4 shrink-0 ${
                      isSelected ? 'text-[#0D9488]' : 'text-slate-400'
                    }`}
                    aria-hidden="true"
                  />
                )}
                <span className="font-mono text-[13px] truncate">
                  {node.name}
                  {isDir ? '/' : ''}
                </span>
              </button>
            </div>

            <span className="text-[11px] font-mono tabular-nums text-slate-400 shrink-0">
              S{node.sprint}
            </span>
          </div>

          {isDir && isExpanded && node.children && node.children.length > 0 && (
            <div>{renderNodes(node.children, depth + 1)}</div>
          )}
        </div>
      );
    });
  };

  const hasActiveFilters =
    query.trim().length > 0 || sprintFilter !== 'all' || layerFilter !== 'all';

  return (
    <section
      aria-label="Repository file tree"
      className="bg-white border border-slate-200 rounded-lg flex flex-col overflow-hidden"
    >
      <div className="p-4 border-b border-slate-200 space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Directory Explorer
          </h2>
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <button
              type="button"
              onClick={handleExpandAll}
              className="hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
            >
              Expand all
            </button>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={handleCollapseAll}
              className="hover:text-slate-900 transition-colors cursor-pointer whitespace-nowrap"
            >
              Collapse
            </button>
          </div>
        </div>

        <div className="relative">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => {
              logFunctionCall('FileTreeExplorer.setQuery', { value: e.target.value });
              setQuery(e.target.value);
            }}
            placeholder="Filter path, rule, or keyword..."
            aria-label="Search repository files"
            className="w-full pl-9 pr-3 py-2 text-sm bg-slate-50 border border-slate-200 rounded-md text-slate-900 placeholder:text-slate-400 focus:bg-white focus:outline-none focus:border-[#0D9488]"
          />
        </div>

        <div className="flex items-center justify-between gap-2">
          <div
            role="group"
            aria-label="Filter by sprint"
            className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md"
          >
            {SPRINT_OPTIONS.map((opt) => (
              <button
                key={String(opt.value)}
                type="button"
                onClick={() => {
                  logFunctionCall('FileTreeExplorer.setSprintFilter', {
                    sprint: opt.value,
                  });
                  setSprintFilter(opt.value);
                }}
                className={`px-2.5 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                  sprintFilter === opt.value
                    ? 'bg-white text-[#0F172A] shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by architectural layer"
            value={layerFilter}
            onChange={(e) => {
              const nextLayer = e.target.value as ProjectLayer | 'all';
              logFunctionCall('FileTreeExplorer.setLayerFilter', {
                layer: nextLayer,
              });
              setLayerFilter(nextLayer);
            }}
            className="text-xs bg-white border border-slate-200 rounded-md px-2.5 py-1.5 text-slate-700 focus:outline-none focus:border-[#0D9488]"
          >
            {LAYER_OPTIONS.map((layer) => (
              <option key={layer} value={layer}>
                {layer === 'all' ? 'All layers' : layer}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="p-2 overflow-y-auto max-h-[600px] space-y-0.5">
        {filteredTree.length > 0 ? (
          renderNodes(filteredTree, 0)
        ) : (
          <div className="py-10 px-4 text-center space-y-3">
            <p className="text-sm text-slate-600">
              No files match the current search or filter combination.
            </p>
            {hasActiveFilters && (
              <button
                type="button"
                onClick={handleResetFilters}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0D9488] border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Reset filters</span>
              </button>
            )}
          </div>
        )}
      </div>
    </section>
  );
}

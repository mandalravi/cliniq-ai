/**
 * Repository Tree Traversal, Filtering, Lookup, and ASCII Formatting Utilities.
 *
 * Feature Overview:
 * Provides pure, deterministic operations over the hierarchical `ProjectFileNode` tree.
 * Separating tree manipulation from React presentation components enables clean unit
 * reasoning, consistent counts across the sidebar and Markdown exporter, and fast live
 * filtering by query string, sprint number, and architectural layer.
 *
 * Use Cases:
 * 1. Live Explorer Filtering: Prunes non-matching branches while keeping parent directories
 *    visible whenever any descendant file matches the active search or filter criteria.
 * 2. Cross-View File Jumps: Resolves canonical paths (e.g. `backend/app/services/explain.py`)
 *    from Architecture, Detection, or API views directly to a selectable `ProjectFileNode`.
 * 3. ASCII Tree Rendering: Generates a clean text directory tree diagram used inside
 *    the generated `PROJECT_STRUCTURE.md` artifact.
 */

import { ProjectFileNode, ProjectLayer, SprintNumber } from '../types/projectDocs';
import { logFunctionCall } from './logger';

/**
 * Recursively flattens a hierarchical `ProjectFileNode` array into a single depth-first list.
 *
 * @param nodes - Root or nested array of repository tree nodes.
 * @returns Flat array containing every directory and file node in traversal order.
 */
export function flattenProjectTree(nodes: ProjectFileNode[]): ProjectFileNode[] {
  const result: ProjectFileNode[] = [];
  const visit = (items: ProjectFileNode[]) => {
    for (const node of items) {
      result.push(node);
      if (node.children && node.children.length > 0) {
        visit(node.children);
      }
    }
  };
  visit(nodes);
  return result;
}

/**
 * Computes aggregate counts of directories and files across the repository tree.
 *
 * @param nodes - Repository tree root nodes.
 * @returns Object with total directory count, file count, and combined node count.
 */
export function countTreeNodes(nodes: ProjectFileNode[]): {
  directories: number;
  files: number;
  total: number;
} {
  const flat = flattenProjectTree(nodes);
  let directories = 0;
  let files = 0;
  for (const node of flat) {
    if (node.type === 'directory') {
      directories += 1;
    } else {
      files += 1;
    }
  }
  return { directories, files, total: flat.length };
}

/**
 * Finds a single node in the repository tree matching an exact or normalized path.
 *
 * @param nodes - Repository tree root nodes.
 * @param targetPath - Relative file or directory path (e.g., `backend/app/services/rules.py`).
 * @returns Matching `ProjectFileNode` or `undefined` if not found.
 */
export function findNodeByPath(
  nodes: ProjectFileNode[],
  targetPath: string,
): ProjectFileNode | undefined {
  logFunctionCall('findNodeByPath', { targetPath });
  const normalized = targetPath.replace(/^\/+/, '');
  const flat = flattenProjectTree(nodes);
  return flat.find(
    (node) =>
      node.path === normalized ||
      node.path.replace(/\/$/, '') === normalized.replace(/\/$/, ''),
  );
}

/**
 * Collects all directory node IDs in the tree so the explorer can initialize expanded
 * or expand/collapse all directories in one click.
 *
 * @param nodes - Repository tree root nodes.
 * @returns Array of directory node IDs.
 */
export function getAllDirectoryIds(nodes: ProjectFileNode[]): string[] {
  return flattenProjectTree(nodes)
    .filter((node) => node.type === 'directory')
    .map((node) => node.id);
}

/**
 * Filters the repository tree by search query, sprint number, and architectural layer.
 * Keeps any directory that either matches directly or contains at least one matching descendant.
 *
 * @param nodes - Repository tree root nodes.
 * @param query - Case-insensitive text search matched against path, summary, and responsibilities.
 * @param sprintFilter - Optional sprint number (`1`–`4`) or `'all'`.
 * @param layerFilter - Optional `ProjectLayer` or `'all'`.
 * @returns Pruned tree array preserving hierarchy for matching nodes.
 */
export function filterProjectTree(
  nodes: ProjectFileNode[],
  query: string,
  sprintFilter: SprintNumber | 'all',
  layerFilter: ProjectLayer | 'all',
): ProjectFileNode[] {
  logFunctionCall('filterProjectTree', { query, sprintFilter, layerFilter });
  const q = query.trim().toLowerCase();

  const matchesNode = (node: ProjectFileNode): boolean => {
    const matchesSprint = sprintFilter === 'all' || node.sprint === sprintFilter;
    const matchesLayer = layerFilter === 'all' || node.layer === layerFilter;
    if (!matchesSprint || !matchesLayer) {
      return false;
    }
    if (!q) {
      return true;
    }
    const searchable = [
      node.name,
      node.path,
      node.summary,
      ...node.responsibilities,
      ...(node.dependencies ?? []),
    ]
      .join(' ')
      .toLowerCase();
    return searchable.includes(q);
  };

  const prune = (items: ProjectFileNode[]): ProjectFileNode[] => {
    const kept: ProjectFileNode[] = [];
    for (const node of items) {
      const filteredChildren = node.children ? prune(node.children) : [];
      if (matchesNode(node) || filteredChildren.length > 0) {
        kept.push({
          ...node,
          children: node.children ? filteredChildren : undefined,
        });
      }
    }
    return kept;
  };

  return prune(nodes);
}

/**
 * Renders the hierarchical `ProjectFileNode` tree into a clean ASCII directory tree diagram
 * suitable for Markdown documentation files.
 *
 * @param nodes - Repository tree root nodes.
 * @returns Multi-line ASCII directory tree string with concise inline annotations.
 */
export function renderAsciiTree(nodes: ProjectFileNode[]): string {
  logFunctionCall('renderAsciiTree', { rootCount: nodes.length });
  const lines: string[] = ['cliniq-ai/'];

  const walk = (items: ProjectFileNode[], prefix: string) => {
    items.forEach((node, index) => {
      const isLast = index === items.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      const displayName = node.type === 'directory' ? `${node.name}/` : node.name;
      const sprintTag = `[Sprint ${node.sprint}]`;
      lines.push(`${prefix}${connector}${displayName}  ${sprintTag}`);
      if (node.children && node.children.length > 0) {
        const nextPrefix = `${prefix}${isLast ? '    ' : '│   '}`;
        walk(node.children, nextPrefix);
      }
    });
  };

  walk(nodes, '');
  return lines.join('\n');
}

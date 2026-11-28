/**
 * Selected File & Directory Documentation Inspector Panel.
 *
 * Feature Overview:
 * Displays exhaustive technical documentation for whichever directory or file is
 * currently selected in `FileTreeExplorer.tsx`. Presents canonical path, sprint
 * assignment, architectural layer, concise executive summary, bulleted responsibilities,
 * inputs/outputs, cross-file dependencies (clickable to jump directly to linked files),
 * JSON/Python contract snippets, and copyable CLI verification commands.
 *
 * Use Cases:
 * 1. Module Deep-Dive: Understanding exactly what `explain.py`, `rules.py`, `schema.sql`,
 *    or `UploadPage.tsx` does and how it fits into the 4-sprint plan.
 * 2. Dependency Traversal: Clicking a dependency path to jump straight to that file's spec.
 * 3. Instant Verification: Copying the exact pytest, python, or bash command to validate
 *    the selected module locally or in GCP.
 */

import { ArrowUpRight, Check, Copy, Terminal } from 'lucide-react';
import { useState } from 'react';
import { ProjectFileNode } from '../types/projectDocs';
import { logFunctionCall } from '../utils/logger';
import { copyTextToClipboard } from '../utils/markdownGenerator';

interface FileDetailInspectorProps {
  node: ProjectFileNode;
  onJumpToPath: (path: string) => void;
}

/**
 * Renders the detailed documentation inspector for the active `ProjectFileNode`.
 *
 * @param props - Selected file/directory node and handler to jump to a dependency path.
 * @returns Documentation detail pane.
 */
export function FileDetailInspector({
  node,
  onJumpToPath,
}: FileDetailInspectorProps) {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);

  /**
   * Copies text (file path, verification command, or contract snippet) and shows brief feedback.
   *
   * @param text - String to copy.
   * @param key - Identifier of the copy control to display checkmark confirmation.
   */
  const handleCopy = async (text: string, key: string) => {
    logFunctionCall('FileDetailInspector.handleCopy', { key, path: node.path });
    const ok = await copyTextToClipboard(text, key);
    if (ok) {
      setCopiedKey(key);
      window.setTimeout(() => setCopiedKey(null), 1800);
    }
  };

  return (
    <article className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
      <div className="p-6 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-xs text-slate-500">
            <span className="font-medium text-[#0D9488]">{node.layer}</span>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">Sprint {node.sprint}</span>
            <span aria-hidden="true">·</span>
            <span>{node.type === 'directory' ? 'Directory' : 'Source File'}</span>
          </div>

          <button
            type="button"
            onClick={() => handleCopy(node.path, 'path')}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 border border-slate-200 rounded-md hover:bg-slate-50 transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            {copiedKey === 'path' ? (
              <Check className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            )}
            <span>{copiedKey === 'path' ? 'Path copied' : 'Copy path'}</span>
          </button>
        </div>

        <h1 className="text-xl sm:text-2xl font-bold font-mono text-[#0F172A] break-all">
          {node.path}
        </h1>

        <p className="text-[15px] leading-relaxed text-slate-600 max-w-3xl">
          {node.summary}
        </p>
      </div>

      <div className="p-6 space-y-4">
        <h3 className="text-sm font-semibold text-[#0F172A]">
          Core Responsibilities
        </h3>
        <ul className="space-y-2.5 text-sm text-slate-700 leading-relaxed">
          {node.responsibilities.map((item, idx) => (
            <li key={idx} className="flex items-start gap-3">
              <span className="font-mono tabular-nums text-xs text-slate-400 mt-1 shrink-0">
                {String(idx + 1).padStart(2, '0')}.
              </span>
              <span>{item}</span>
            </li>
          ))}
        </ul>
      </div>

      {(node.inputs || node.outputs) && (
        <div className="p-6 grid grid-cols-1 md:grid-cols-2 gap-6">
          {node.inputs && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">Inputs</h3>
              <ul className="space-y-1.5 text-sm text-slate-600">
                {node.inputs.map((inp, idx) => (
                  <li key={idx}>{inp}</li>
                ))}
              </ul>
            </div>
          )}
          {node.outputs && (
            <div className="space-y-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">Outputs</h3>
              <ul className="space-y-1.5 text-sm text-slate-600">
                {node.outputs.map((out, idx) => (
                  <li key={idx}>{out}</li>
                ))}
              </ul>
            </div>
          )}
        </div>
      )}

      {node.children && node.children.length > 0 && (
        <div className="p-6 space-y-3">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Contained Modules ({node.children.length})
          </h3>
          <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
            {node.children.map((child) => (
              <button
                key={child.id}
                type="button"
                onClick={() => {
                  logFunctionCall('FileDetailInspector.clickChild', {
                    path: child.path,
                  });
                  onJumpToPath(child.path);
                }}
                className="w-full flex items-center justify-between gap-4 px-4 py-2.5 text-left hover:bg-slate-50 transition-colors cursor-pointer"
              >
                <div className="min-w-0">
                  <div className="font-mono text-xs font-medium text-[#0F172A] truncate">
                    {child.path}
                  </div>
                  <div className="text-xs text-slate-500 truncate mt-0.5">
                    {child.summary}
                  </div>
                </div>
                <span className="inline-flex items-center gap-1 text-xs text-[#0D9488] font-medium whitespace-nowrap shrink-0">
                  <span>Inspect</span>
                  <ArrowUpRight className="w-3.5 h-3.5" aria-hidden="true" />
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {node.contractSnippet && (
        <div className="p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Schema / Interface Contract
            </h3>
            <button
              type="button"
              onClick={() => handleCopy(node.contractSnippet ?? '', 'snippet')}
              className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {copiedKey === 'snippet' ? (
                <Check className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedKey === 'snippet' ? 'Copied' : 'Copy snippet'}</span>
            </button>
          </div>
          <pre className="p-4 bg-[#0F172A] text-slate-100 text-xs font-mono leading-relaxed rounded-md overflow-x-auto">
            <code>{node.contractSnippet}</code>
          </pre>
        </div>
      )}

      {node.verificationCommand && (
        <div className="p-6 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-semibold text-[#0F172A] flex items-center gap-2">
              <Terminal className="w-4 h-4 text-slate-400" aria-hidden="true" />
              <span>Verification Command</span>
            </h3>
            <button
              type="button"
              onClick={() => handleCopy(node.verificationCommand ?? '', 'cmd')}
              className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {copiedKey === 'cmd' ? (
                <Check className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedKey === 'cmd' ? 'Copied' : 'Copy command'}</span>
            </button>
          </div>
          <pre className="p-3.5 bg-slate-900 text-teal-200 text-xs font-mono rounded-md overflow-x-auto">
            <code>{node.verificationCommand}</code>
          </pre>
        </div>
      )}

      {node.dependencies && node.dependencies.length > 0 && (
        <div className="p-6 space-y-3">
          <h3 className="text-sm font-semibold text-[#0F172A]">
            Linked Files & Packages
          </h3>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs font-mono">
            {node.dependencies.map((dep) => {
              const isRepoPath = dep.includes('/');
              return isRepoPath ? (
                <button
                  key={dep}
                  type="button"
                  onClick={() => {
                    logFunctionCall('FileDetailInspector.jumpDependency', { dep });
                    onJumpToPath(dep);
                  }}
                  className="inline-flex items-center gap-1 text-[#0D9488] hover:underline cursor-pointer"
                >
                  <span>{dep}</span>
                  <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                </button>
              ) : (
                <span key={dep} className="text-slate-600">
                  {dep}
                </span>
              );
            })}
          </div>
        </div>
      )}
    </article>
  );
}

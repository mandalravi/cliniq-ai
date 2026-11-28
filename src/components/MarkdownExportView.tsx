/**
 * Generated `PROJECT_STRUCTURE.md` Preview, Source Plan Comparison & Export View.
 *
 * Feature Overview:
 * Renders the complete generated Markdown documentation (`PROJECT_STRUCTURE.md`) produced
 * from the ClinIQ AI Implementation Plan alongside a tab to inspect the original attached
 * source file (`/assets/aistudio/IMPLEMENTATION_PLAN_a8cbf8ba.md`). Provides one-click
 * Copy to Clipboard and Download `.md` file actions with complete loading/error handling.
 *
 * Use Cases:
 * 1. Direct Documentation Delivery: Inspecting, copying, or downloading the generated
 *    `PROJECT_STRUCTURE.md` for immediate commit to the ClinIQ AI repository.
 * 2. Traceability Audit: Switching to the Original Source Plan tab to verify complete
 *    fidelity against `IMPLEMENTATION_PLAN_a8cbf8ba.md`.
 */

import { Check, Copy, Download, FileText } from 'lucide-react';
import { useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import { useSourceMarkdown } from '../hooks/useSourceMarkdown';
import { logFunctionCall } from '../utils/logger';
import {
  copyTextToClipboard,
  downloadMarkdownFile,
} from '../utils/markdownGenerator';

interface MarkdownExportViewProps {
  generatedMarkdown: string;
}

/**
 * Renders the Markdown export workbench with Generated vs. Source Plan tabs.
 *
 * @param props - Pre-compiled `PROJECT_STRUCTURE.md` Markdown text.
 * @returns Markdown preview and export view.
 */
export function MarkdownExportView({
  generatedMarkdown,
}: MarkdownExportViewProps) {
  const [activeTab, setActiveTab] = useState<'generated' | 'source'>('generated');
  const [copied, setCopied] = useState(false);
  const sourcePlan = useSourceMarkdown();

  const currentContent =
    activeTab === 'generated' ? generatedMarkdown : sourcePlan.content;
  const currentFilename =
    activeTab === 'generated'
      ? APP_CONFIG.app.exportFilename
      : APP_CONFIG.app.sourcePlanFilename;

  /**
   * Copies the active Markdown document to clipboard.
   */
  const handleCopy = async () => {
    logFunctionCall('MarkdownExportView.handleCopy', {
      activeTab,
      filename: currentFilename,
    });
    const ok = await copyTextToClipboard(currentContent, currentFilename);
    if (ok) {
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    }
  };

  /**
   * Downloads the currently viewed Markdown document as a `.md` file.
   */
  const handleDownload = () => {
    logFunctionCall('MarkdownExportView.handleDownload', {
      activeTab,
      filename: currentFilename,
    });
    downloadMarkdownFile(currentContent, currentFilename);
  };

  const lineCount = currentContent ? currentContent.split('\n').length : 0;

  return (
    <div className="space-y-6">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            Generated Project Structure Markdown
          </h1>
          <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
            Portable Markdown documentation synthesized from{' '}
            <span className="font-mono text-slate-800">
              {APP_CONFIG.app.sourcePlanFilename}
            </span>
            . Copy or download <span className="font-mono text-slate-800">PROJECT_STRUCTURE.md</span>{' '}
            directly into your repository root.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            disabled={!currentContent}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-200 rounded-md hover:bg-slate-50 disabled:opacity-50 transition-colors cursor-pointer whitespace-nowrap"
          >
            {copied ? (
              <Check className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
            ) : (
              <Copy className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            )}
            <span>{copied ? 'Copied Markdown' : 'Copy Markdown'}</span>
          </button>

          <button
            type="button"
            onClick={handleDownload}
            disabled={!currentContent}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download {currentFilename}</span>
          </button>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
          <div
            role="tablist"
            aria-label="Markdown document view"
            className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'generated'}
              onClick={() => {
                logFunctionCall('MarkdownExportView.switchTab', { tab: 'generated' });
                setActiveTab('generated');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'generated'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Generated PROJECT_STRUCTURE.md
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'source'}
              onClick={() => {
                logFunctionCall('MarkdownExportView.switchTab', { tab: 'source' });
                setActiveTab('source');
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'source'
                  ? 'bg-white text-[#0F172A] shadow-xs'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              Source Plan ({APP_CONFIG.app.sourcePlanFilename})
            </button>
          </div>

          <div className="flex items-center gap-2 text-xs font-mono tabular-nums text-slate-500">
            <FileText className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
            <span>{currentFilename}</span>
            <span aria-hidden="true">·</span>
            <span>{lineCount} lines</span>
          </div>
        </div>

        {activeTab === 'source' && sourcePlan.isLoading ? (
          <div className="p-8 space-y-3" aria-busy="true">
            <div className="h-4 bg-slate-100 rounded w-1/3" />
            <div className="h-4 bg-slate-100 rounded w-2/3" />
            <div className="h-4 bg-slate-100 rounded w-1/2" />
          </div>
        ) : activeTab === 'source' && sourcePlan.error ? (
          <div className="p-8 text-sm text-[#DC2626]">
            Unable to load source file ({sourcePlan.error}). You can still inspect and
            download the generated PROJECT_STRUCTURE.md document.
          </div>
        ) : (
          <pre className="p-6 bg-slate-950 text-slate-100 text-xs font-mono leading-relaxed overflow-x-auto max-h-[680px]">
            <code>{currentContent}</code>
          </pre>
        )}
      </section>
    </div>
  );
}

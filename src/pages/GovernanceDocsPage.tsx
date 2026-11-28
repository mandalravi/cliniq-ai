/**
 * Governance Documentation Hub — Shareable BRD, TRD, End User Manual & Architecture Docs.
 *
 * Feature Overview:
 * Consolidates all four stakeholder deliverables inside one structured, print-friendly
 * documentation center:
 *   1. **BRD** (`docs/BRD.md`) — Business Requirements Document
 *   2. **TRD** (`docs/TRD.md`) — Technical Requirements Document
 *   3. **End User Manual** (`docs/END_USER_MANUAL.md`) — Operational Guide
 *   4. **Architecture Blueprint** — Original interactive repository & 4-sprint explorer
 * Renders markdown securely into React JSX elements (zero `dangerouslySetInnerHTML`),
 * supports **Copy Markdown**, **Download `.md`**, **Download All 3 Bundle**, and
 * **Print / Save as PDF** for effortless stakeholder sharing.
 *
 * Use Cases:
 * 1. Stakeholder Handoff: Downloading or printing the BRD, TRD, and End User Manual
 *    directly from the running ClinIQ AI workspace.
 * 2. Quick Operator Onboarding: Reading step-by-step Super Admin, Admin, and Reviewer
 *    instructions inside the application.
 */

import { Check, Copy, Download, FileText, Printer } from 'lucide-react';
import { type ReactNode, useState } from 'react';
import { DemoVideoStudioCard } from '../components/DemoVideoStudioCard';
import { DesktopPackageCard } from '../components/DesktopPackageCard';
import {
  GOVERNANCE_DOCUMENTS,
  type GovernanceDocId,
  type GovernanceDocumentSpec,
} from '../data/governanceDocumentsData';
import type { WorkspaceUserDoc } from '../types/governanceTypes';
import { logFunctionCall } from '../utils/logger';
import { DocsWorkspacePage } from './DocsWorkspacePage';

type DocsHubTab = GovernanceDocId | 'blueprint';

interface GovernanceDocsPageProps {
  token: string;
  currentUser: WorkspaceUserDoc;
}

/**
 * Renders inline markdown formatting (`**bold**`, `` `code` ``, `*italic*`) safely
 * into React nodes without raw HTML injection.
 *
 * @param text - Raw inline markdown text.
 * @returns Array of React nodes.
 */
function renderInlineMarkdown(text: string): ReactNode[] {
  const tokens = text.split(/(\*\*[^*]+\*\*|`[^`]+`|\*[^*]+\*)/g);
  return tokens.map((tok, idx) => {
    if (tok.startsWith('**') && tok.endsWith('**')) {
      return (
        <strong key={idx} className="font-semibold text-[#0F172A]">
          {tok.slice(2, -2)}
        </strong>
      );
    }
    if (tok.startsWith('`') && tok.endsWith('`')) {
      return (
        <code
          key={idx}
          className="px-1.5 py-0.5 bg-slate-100 rounded text-[11px] font-mono text-[#0F172A]"
        >
          {tok.slice(1, -1)}
        </code>
      );
    }
    if (tok.startsWith('*') && tok.endsWith('*')) {
      return (
        <em key={idx} className="italic text-slate-700">
          {tok.slice(1, -1)}
        </em>
      );
    }
    return <span key={idx}>{tok}</span>;
  });
}

/**
 * Parses structured markdown (headings, tables, fenced code blocks, lists, paragraphs)
 * safely into crisp React JSX blocks.
 *
 * @param markdown - Raw UTF-8 markdown document string.
 * @returns Rendered React node array.
 */
function renderSafeMarkdownBlocks(markdown: string): ReactNode[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: ReactNode[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];

    // Fenced code block
    if (line.trim().startsWith('```')) {
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push(
        <pre
          key={`code-${i}`}
          className="bg-[#0F172A] text-slate-100 text-xs font-mono p-4 rounded-md overflow-x-auto leading-relaxed"
        >
          <code>{codeLines.join('\n')}</code>
        </pre>,
      );
      continue;
    }

    // Markdown table
    if (line.trim().startsWith('|') && i + 1 < lines.length && lines[i + 1].includes('---')) {
      const headerCells = line
        .trim()
        .replace(/^\||\|$/g, '')
        .split('|')
        .map((c) => c.trim());
      i += 2;
      const bodyRows: string[][] = [];
      while (i < lines.length && lines[i].trim().startsWith('|')) {
        const rowCells = lines[i]
          .trim()
          .replace(/^\||\|$/g, '')
          .split('|')
          .map((c) => c.trim());
        bodyRows.push(rowCells);
        i += 1;
      }
      blocks.push(
        <div
          key={`table-${i}`}
          className="overflow-x-auto border border-slate-200 rounded-md"
        >
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                {headerCells.map((h, hIdx) => (
                  <th key={hIdx} className="py-2.5 px-3">
                    {renderInlineMarkdown(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 align-top">
              {bodyRows.map((row, rIdx) => (
                <tr key={rIdx}>
                  {row.map((cell, cIdx) => (
                    <td key={cIdx} className="py-2.5 px-3 text-slate-700 leading-relaxed">
                      {renderInlineMarkdown(cell)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>,
      );
      continue;
    }

    // Horizontal rule
    if (line.trim() === '---') {
      blocks.push(<hr key={`hr-${i}`} className="border-slate-200 my-4" />);
      i += 1;
      continue;
    }

    // Headings
    if (line.startsWith('# ')) {
      blocks.push(
        <h1
          key={`h1-${i}`}
          className="text-xl font-bold tracking-tight text-[#0F172A] pt-1"
        >
          {line.slice(2)}
        </h1>,
      );
      i += 1;
      continue;
    }
    if (line.startsWith('## ')) {
      blocks.push(
        <h2
          key={`h2-${i}`}
          className="text-base font-bold text-[#0F172A] pt-4 border-t border-slate-100"
        >
          {line.slice(3)}
        </h2>,
      );
      i += 1;
      continue;
    }
    if (line.startsWith('### ')) {
      blocks.push(
        <h3 key={`h3-${i}`} className="text-sm font-semibold text-[#0F172A] pt-2">
          {line.slice(4)}
        </h3>,
      );
      i += 1;
      continue;
    }

    // Unordered list
    if (line.trim().startsWith('- ')) {
      const items: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('- ')) {
        items.push(lines[i].trim().slice(2));
        i += 1;
      }
      blocks.push(
        <ul
          key={`ul-${i}`}
          className="list-disc pl-5 space-y-1.5 text-xs text-slate-700 leading-relaxed"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ul>,
      );
      continue;
    }

    // Ordered list
    if (/^\d+\.\s+/.test(line.trim())) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push(
        <ol
          key={`ol-${i}`}
          className="list-decimal pl-5 space-y-1.5 text-xs text-slate-700 leading-relaxed"
        >
          {items.map((item, idx) => (
            <li key={idx}>{renderInlineMarkdown(item)}</li>
          ))}
        </ol>,
      );
      continue;
    }

    // Blank line
    if (!line.trim()) {
      i += 1;
      continue;
    }

    // Standard paragraph
    blocks.push(
      <p key={`p-${i}`} className="text-xs sm:text-sm text-slate-700 leading-relaxed">
        {renderInlineMarkdown(line)}
      </p>,
    );
    i += 1;
  }

  return blocks;
}

/**
 * Triggers a `.md` download for a governance document.
 *
 * @param filename - Target markdown filename.
 * @param content - UTF-8 markdown text.
 */
function downloadMarkdown(filename: string, content: string): void {
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Renders the Governance Documentation Hub (BRD, TRD, End User Manual, and Architecture Blueprint).
 *
 * @returns Interactive tabbed documentation reader and export hub.
 */
export function GovernanceDocsPage({
  token,
  currentUser,
}: GovernanceDocsPageProps) {
  const [activeTab, setActiveTab] = useState<DocsHubTab>('desktop_readme');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const activeDoc: GovernanceDocumentSpec | null =
    GOVERNANCE_DOCUMENTS.find((d) => d.id === activeTab) ?? null;

  /**
   * Copies the active document markdown into the user's clipboard.
   *
   * @param doc - Target `GovernanceDocumentSpec`.
   */
  const handleCopy = async (docSpec: GovernanceDocumentSpec) => {
    logFunctionCall('GovernanceDocsPage.handleCopy', { docId: docSpec.id });
    try {
      await navigator.clipboard.writeText(docSpec.content);
      setCopiedId(docSpec.id);
      window.setTimeout(() => setCopiedId(null), 2000);
    } catch {
      // Clipboard fallback ignored cleanly
    }
  };

  /**
   * Downloads a combined markdown pack containing BRD, TRD, and End User Manual.
   */
  const handleDownloadPack = () => {
    logFunctionCall('GovernanceDocsPage.handleDownloadPack', {});
    const combined = GOVERNANCE_DOCUMENTS.map((d) => d.content).join(
      '\n\n---\n\n',
    );
    downloadMarkdown('ClinIQ_AI_BRD_TRD_UserManual_Pack.md', combined);
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 print:hidden">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            BRD, TRD & End User Manual
          </h1>
          <p className="text-xs text-slate-600">
            Shareable business, technical, and operator documentation synced directly with
            the ClinIQ AI codebase.
          </p>
        </div>

        <button
          type="button"
          onClick={handleDownloadPack}
          className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md transition-colors cursor-pointer self-start md:self-auto"
        >
          <Download className="w-3.5 h-3.5" aria-hidden="true" />
          <span>Download All Docs (.md Pack)</span>
        </button>
      </div>

      {/* Complete Local Desktop Package (.zip) Download & Quick Start */}
      <DesktopPackageCard token={token} currentUser={currentUser} />

      {/* Product Demo Video Studio (1080p MP4 + Optional Gemini TTS Voiceover) */}
      <DemoVideoStudioCard token={token} currentUser={currentUser} />

      {/* Document Switcher Tabs */}
      <nav
        aria-label="Governance document tabs"
        className="flex flex-wrap items-center gap-1.5 border-b border-slate-200 pb-2.5 print:hidden"
      >
        {GOVERNANCE_DOCUMENTS.map((docSpec) => {
          const active = activeTab === docSpec.id;
          return (
            <button
              key={docSpec.id}
              type="button"
              onClick={() => {
                logFunctionCall('GovernanceDocsPage.selectTab', { tab: docSpec.id });
                setActiveTab(docSpec.id);
              }}
              className={`inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0D9488] text-white'
                  : 'bg-white border border-slate-200 text-slate-700 hover:bg-slate-50'
              }`}
            >
              <FileText className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{docSpec.shortLabel}</span>
            </button>
          );
        })}

        <button
          type="button"
          onClick={() => {
            logFunctionCall('GovernanceDocsPage.selectTab', { tab: 'blueprint' });
            setActiveTab('blueprint');
          }}
          className={`px-3.5 py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            activeTab === 'blueprint'
              ? 'bg-[#0F172A] text-white'
              : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
          }`}
        >
          Architecture & Project Structure
        </button>
      </nav>

      {activeTab === 'blueprint' ? (
        <DocsWorkspacePage />
      ) : (
        activeDoc && (
          <article className="bg-white border border-slate-200 rounded-lg overflow-hidden print:border-0">
            <header className="px-6 py-4 bg-slate-50/80 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3 print:hidden">
              <div>
                <div className="text-sm font-bold text-[#0F172A]">
                  {activeDoc.title} ({activeDoc.version})
                </div>
                <div className="text-xs text-slate-500 mt-0.5">
                  Audience: {activeDoc.audience}
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => void handleCopy(activeDoc)}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                >
                  {copiedId === activeDoc.id ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                      <span>Copied</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                      <span>Copy Markdown</span>
                    </>
                  )}
                </button>
                <button
                  type="button"
                  onClick={() => {
                    logFunctionCall('GovernanceDocsPage.downloadSingle', {
                      filename: activeDoc.filename,
                    });
                    downloadMarkdown(activeDoc.filename, activeDoc.content);
                  }}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 rounded-md cursor-pointer"
                >
                  <Download className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Download {activeDoc.filename}</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" aria-hidden="true" />
                  <span>Print / PDF</span>
                </button>
              </div>
            </header>

            <div className="p-6 sm:p-8 space-y-4">
              {renderSafeMarkdownBlocks(activeDoc.content)}
            </div>
          </article>
        )
      )}
    </div>
  );
}

/**
 * Multi-Format Study Export Bundle & Live File Previewer for the ClinIQ AI Workbench.
 *
 * Feature Overview:
 * Renders Artifact 5 (Export Bundle) of the Trial Data Workbench, organizing all 12
 * generated study deliverables into grouped categories (`Protocol`, `eCRF`, `EDC Domains`,
 * `Central Lab`, `Full Bundle`) with:
 *   - **Interactive File Preview Pane**: Supports rendered CSV table preview (first 40 rows
 *     with safe cell parsing) or raw text preview for CSV, Markdown, and JSON artifacts.
 *   - **Single-Click Copy & Download**: Formula-safe `.csv`, structured `.md`, and `.json`
 *     downloads, plus a shortcut button to download the complete study archive JSON.
 *   - **ClinIQ AI Analyzer Integration**: Direct trigger to send the generated cohort into
 *     ClinIQ AI's live Gemini 4 clinical quality detection pipeline.
 *
 * Use Cases:
 * 1. Artifact Inspection & Sharing: Reviewing exact CSV headers, protocol Markdown, or
 *    JSON schemas prior to downloading for EDC UAT or sponsor review.
 * 2. Direct AI Pipeline Evaluation: Streaming custom synthetic cohorts into ClinIQ AI
 *    without manually downloading and re-uploading three CSV files.
 */

import {
  Check,
  Copy,
  Download,
  FileCode2,
  FileSpreadsheet,
  FileText,
  Play,
  Table2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import type { ExportBundleFile } from '../../types/workbenchTypes';
import { logFunctionCall } from '../../utils/logger';

interface ExportBundleTabProps {
  files: ExportBundleFile[];
  isRunningAnalyzer: boolean;
  onDownloadFile: (filename: string, content: string, mimeType: string) => void;
  onSendToAnalyzer: () => void;
}

const MIME_MAP: Record<ExportBundleFile['format'], string> = {
  csv: 'text/csv;charset=utf-8',
  md: 'text/markdown;charset=utf-8',
  json: 'application/json;charset=utf-8',
};

/**
 * Parses an RFC-4180 CSV string into rows of string cells (bounded for UI preview).
 *
 * @param csvText - Raw CSV payload.
 * @param maxRows - Maximum number of rows (including header) to parse.
 * @returns 2D array of cell strings plus total line count.
 */
function parseCsvPreview(
  csvText: string,
  maxRows = 41,
): { rows: string[][]; totalRows: number } {
  const lines = csvText.split(/\r?\n/).filter((l) => l.length > 0);
  const totalRows = Math.max(0, lines.length - 1);
  const slice = lines.slice(0, maxRows);

  const rows = slice.map((line) => {
    const cells: string[] = [];
    let current = '';
    let inQuotes = false;

    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (inQuotes) {
        if (ch === '"' && line[i + 1] === '"') {
          current += '"';
          i += 1;
        } else if (ch === '"') {
          inQuotes = false;
        } else {
          current += ch;
        }
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        cells.push(current);
        current = '';
      } else {
        current += ch;
      }
    }
    cells.push(current);
    return cells;
  });

  return { rows, totalRows };
}

/**
 * Renders the Export Bundle master-detail previewer and multi-format download center.
 *
 * @param props - Exportable files list, analyzer loading state, download and analyzer handlers.
 * @returns Export Bundle tab component.
 */
export function ExportBundleTab({
  files,
  isRunningAnalyzer,
  onDownloadFile,
  onSendToAnalyzer,
}: ExportBundleTabProps) {
  const [selectedFileId, setSelectedFileId] = useState<string>(
    files[0]?.id ?? 'protocol_md',
  );
  const [csvDisplayMode, setCsvDisplayMode] = useState<'table' | 'raw'>('table');
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const selectedFile = useMemo(
    () => files.find((f) => f.id === selectedFileId) ?? files[0],
    [files, selectedFileId],
  );

  const groupedFiles = useMemo(() => {
    const groups: Array<{
      group: ExportBundleFile['artifactGroup'];
      items: ExportBundleFile[];
    }> = [
      { group: 'Protocol', items: [] },
      { group: 'eCRF', items: [] },
      { group: 'EDC Domains', items: [] },
      { group: 'Central Lab', items: [] },
      { group: 'Full Bundle', items: [] },
    ];
    for (const file of files) {
      const bucket = groups.find((g) => g.group === file.artifactGroup);
      if (bucket) bucket.items.push(file);
    }
    return groups.filter((g) => g.items.length > 0);
  }, [files]);

  const csvPreview = useMemo(() => {
    if (!selectedFile || selectedFile.format !== 'csv') return null;
    return parseCsvPreview(selectedFile.content, 41);
  }, [selectedFile]);

  const fullBundleFile = useMemo(
    () => files.find((f) => f.id === 'full_bundle_json') ?? null,
    [files],
  );

  /**
   * Copies the active file's text payload to the system clipboard.
   *
   * @param file - File to copy.
   */
  const handleCopy = async (file: ExportBundleFile) => {
    logFunctionCall('ExportBundleTab.handleCopy', {
      fileId: file.id,
      filename: file.filename,
    });
    try {
      await navigator.clipboard.writeText(file.content);
      setCopiedId(file.id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard API unavailable in restricted context
    }
  };

  /**
   * Returns an appropriate Lucide icon for the file format.
   *
   * @param format - `'csv' | 'md' | 'json'`.
   * @returns Icon JSX.
   */
  const renderFormatIcon = (format: ExportBundleFile['format']) => {
    if (format === 'csv') {
      return <FileSpreadsheet className="w-3.5 h-3.5 text-[#0D9488] shrink-0" aria-hidden="true" />;
    }
    if (format === 'md') {
      return <FileText className="w-3.5 h-3.5 text-[#2563EB] shrink-0" aria-hidden="true" />;
    }
    return <FileCode2 className="w-3.5 h-3.5 text-[#D97706] shrink-0" aria-hidden="true" />;
  };

  if (!selectedFile) return null;

  const byteSizeKb = (new Blob([selectedFile.content]).size / 1024).toFixed(1);

  return (
    <div className="space-y-6">
      {/* Top Bundle Action Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-[#0F172A]">
            Study Artifact Export Bundle ({files.length} files ready)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Preview or download any generated Protocol, CDASH eCRF, EDC Domain, Central Lab Transfer, or Reconciliation file as CSV, Markdown, or JSON.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          {fullBundleFile && (
            <button
              type="button"
              onClick={() =>
                onDownloadFile(
                  fullBundleFile.filename,
                  fullBundleFile.content,
                  MIME_MAP.json,
                )
              }
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
              <span>Download Full Bundle (.json)</span>
            </button>
          )}

          <button
            type="button"
            disabled={isRunningAnalyzer}
            onClick={onSendToAnalyzer}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isRunningAnalyzer
                ? 'Running ClinIQ AI Analysis...'
                : 'Load Cohort into ClinIQ AI Analyzer'}
            </span>
          </button>
        </div>
      </div>

      {/* Master-Detail File Browser & Live Preview */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* File List Sidebar */}
        <aside className="xl:col-span-4 bg-white border border-slate-200 rounded-lg p-4 space-y-5 h-fit">
          {groupedFiles.map((group) => (
            <div key={group.group} className="space-y-1.5">
              <div className="px-2 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                {group.group}
              </div>
              <div className="space-y-1">
                {group.items.map((file) => {
                  const active = file.id === selectedFile.id;
                  return (
                    <button
                      key={file.id}
                      type="button"
                      onClick={() => {
                        logFunctionCall('ExportBundleTab.selectFile', {
                          fileId: file.id,
                          filename: file.filename,
                        });
                        setSelectedFileId(file.id);
                      }}
                      className={`w-full text-left px-3 py-2.5 rounded-md border transition-colors cursor-pointer ${
                        active
                          ? 'bg-[#0F172A] text-white border-[#0F172A]'
                          : 'bg-white text-slate-700 border-transparent hover:bg-slate-50 hover:border-slate-200'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-2 min-w-0">
                          {renderFormatIcon(file.format)}
                          <span className="font-mono text-xs truncate">
                            {file.filename}
                          </span>
                        </span>
                        <span
                          className={`text-[10px] font-mono uppercase shrink-0 ${
                            active ? 'text-teal-200' : 'text-slate-400'
                          }`}
                        >
                          .{file.format}
                        </span>
                      </div>
                      <div
                        className={`text-[11px] mt-1 truncate ${
                          active ? 'text-slate-300' : 'text-slate-500'
                        }`}
                      >
                        {file.recordCountLabel}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>
          ))}
        </aside>

        {/* Live Preview Pane */}
        <section className="xl:col-span-8 bg-white border border-slate-200 rounded-lg overflow-hidden flex flex-col">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                {renderFormatIcon(selectedFile.format)}
                <h3 className="font-mono text-sm font-semibold text-[#0F172A] truncate">
                  {selectedFile.filename}
                </h3>
                <span className="text-slate-300" aria-hidden="true">·</span>
                <span className="text-xs font-mono text-slate-500 shrink-0">
                  {byteSizeKb} KB
                </span>
              </div>
              <p className="text-xs text-slate-500 mt-1">
                {selectedFile.description}
              </p>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              {selectedFile.format === 'csv' && (
                <button
                  type="button"
                  onClick={() =>
                    setCsvDisplayMode((m) => (m === 'table' ? 'raw' : 'table'))
                  }
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
                >
                  <Table2 className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                  <span>{csvDisplayMode === 'table' ? 'Raw CSV' : 'Table View'}</span>
                </button>
              )}

              <button
                type="button"
                onClick={() => void handleCopy(selectedFile)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-medium text-slate-700 bg-white border border-slate-200 hover:bg-slate-50 rounded-md cursor-pointer"
              >
                {copiedId === selectedFile.id ? (
                  <>
                    <Check className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3.5 h-3.5 text-slate-400" aria-hidden="true" />
                    <span>Copy</span>
                  </>
                )}
              </button>

              <button
                type="button"
                onClick={() =>
                  onDownloadFile(
                    selectedFile.filename,
                    selectedFile.content,
                    MIME_MAP[selectedFile.format],
                  )
                }
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 rounded-md cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Download</span>
              </button>
            </div>
          </div>

          {/* Preview Body */}
          <div className="flex-1 overflow-auto max-h-[580px]">
            {selectedFile.format === 'csv' &&
            csvDisplayMode === 'table' &&
            csvPreview &&
            csvPreview.rows.length > 0 ? (
              <div>
                <table className="w-full text-left border-collapse text-xs">
                  <thead className="sticky top-0 bg-slate-50 border-b border-slate-200">
                    <tr className="text-[11px] font-mono text-slate-500">
                      {csvPreview.rows[0].map((header, idx) => (
                        <th
                          key={`${header}-${idx}`}
                          className="py-2.5 px-3 font-semibold whitespace-nowrap"
                        >
                          {header}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 font-mono text-[11px]">
                    {csvPreview.rows.slice(1).map((row, rowIdx) => (
                      <tr key={rowIdx} className="hover:bg-slate-50/70">
                        {row.map((cell, cellIdx) => (
                          <td
                            key={`${rowIdx}-${cellIdx}`}
                            className="py-2 px-3 text-slate-700 whitespace-nowrap max-w-[260px] truncate"
                          >
                            {cell}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
                {csvPreview.totalRows > 40 && (
                  <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] font-mono text-slate-500">
                    Previewing first 40 of {csvPreview.totalRows} data rows. Click Download for the complete CSV file.
                  </div>
                )}
              </div>
            ) : (
              <pre className="p-5 text-xs font-mono text-slate-800 whitespace-pre-wrap break-words leading-relaxed bg-slate-50/40">
                {selectedFile.content.length > 36000
                  ? `${selectedFile.content.slice(0, 36000)}\n\n... [Preview truncated at 36,000 characters — click Download for complete file (${byteSizeKb} KB)]`
                  : selectedFile.content}
              </pre>
            )}
          </div>
        </section>
      </div>
    </div>
  );
}

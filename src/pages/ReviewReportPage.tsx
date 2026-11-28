/**
 * Screen 6 — Printable Clinical QA Review Report & Export Center.
 *
 * Feature Overview:
 * Compiles the active ClinIQ AI analysis run into a clean, print-ready clinical quality
 * review dossier combining run metadata, KPI and human-review status tallies, the
 * Gemini 4 executive run summary (clearly labeled `"AI-generated - verify with a domain
 * expert"`), and the complete table of flagged findings with their recorded reviewer
 * decisions and justification notes. Supports one-click CSV report download, structured
 * JSON dossier export, and browser print (`window.print()`).
 *
 * Use Cases:
 * 1. Site Query & Monitoring Handoff: Exporting the formula-safe CSV report for
 *    downstream EDC query tracking or clinical monitoring meetings.
 * 2. Archival QA Dossier: Printing or downloading the JSON report capturing all
 *    evidence rows, AI explanations, and timestamped human review sign-offs.
 */

import { Download, FileJson, Printer } from 'lucide-react';
import { useState } from 'react';
import {
  type AnalysisRun,
  ClinicalSeverity,
  type EnrichedFinding,
} from '../../server/types/clinicalTypes';
import { APP_CONFIG } from '../config/appConfig';
import { CliniqApiError, downloadRunReport } from '../services/cliniqApiClient';
import { logFunctionCall } from '../utils/logger';

interface ReviewReportPageProps {
  token: string;
  run: AnalysisRun;
  onSelectFinding: (findingId: string) => void;
}

/**
 * Formats finding severity to clinical text styling.
 *
 * @param severity - Severity enum value.
 * @returns Tailwind class string.
 */
function severityClass(severity: ClinicalSeverity): string {
  switch (severity) {
    case ClinicalSeverity.High:
      return 'text-[#DC2626] font-semibold';
    case ClinicalSeverity.Medium:
      return 'text-[#D97706] font-semibold';
    default:
      return 'text-[#2563EB] font-semibold';
  }
}

/**
 * Formats review status enum into plain clinical label.
 *
 * @param status - Machine review status string.
 * @returns Readable clinical status label.
 */
function readableStatus(status: EnrichedFinding['status']): string {
  switch (status) {
    case 'confirmed':
      return 'Confirmed';
    case 'dismissed':
      return 'Dismissed';
    case 'needs_follow_up':
      return 'Needs follow-up';
    default:
      return 'Open';
  }
}

/**
 * Renders the Printable Review Report & Export Center screen (Screen 6).
 *
 * @param props - Auth token, active run, and finding drill-down callback.
 * @returns Print-friendly report view with CSV, JSON, and print controls.
 */
export function ReviewReportPage({
  token,
  run,
  onSelectFinding,
}: ReviewReportPageProps) {
  const [exporting, setExporting] = useState<'csv' | 'json' | null>(null);
  const [exportError, setExportError] = useState<string | null>(null);

  /**
   * Downloads the active run report in CSV or JSON format via Bearer-authenticated API.
   *
   * @param format - `'csv'` or `'json'`.
   */
  const handleDownload = async (format: 'csv' | 'json') => {
    logFunctionCall('ReviewReportPage.handleDownload', {
      runId: run.run_id,
      format,
    });
    setExportError(null);
    setExporting(format);
    try {
      await downloadRunReport(token, run.run_id, format);
    } catch (err: unknown) {
      setExportError(
        err instanceof CliniqApiError
          ? err.message
          : `Failed to export ${format.toUpperCase()} report.`,
      );
    } finally {
      setExporting(null);
    }
  };

  /**
   * Invokes the browser print dialog for PDF / paper QA archival.
   */
  const handlePrint = () => {
    logFunctionCall('ReviewReportPage.handlePrint', { runId: run.run_id });
    window.print();
  };

  return (
    <div className="space-y-6">
      {/* Screen-only Action Header */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 print:hidden">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Clinical QA Review Report
          </h1>
          <p className="text-xs text-slate-500">
            Export formula-safe CSV or structured JSON dossiers, or print directly to PDF.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleDownload('csv')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{exporting === 'csv' ? 'Exporting CSV...' : 'Download CSV'}</span>
          </button>

          <button
            type="button"
            disabled={exporting !== null}
            onClick={() => void handleDownload('json')}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
          >
            <FileJson className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{exporting === 'json' ? 'Exporting JSON...' : 'Download JSON'}</span>
          </button>

          <button
            type="button"
            onClick={handlePrint}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
          >
            <Printer className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Print Report</span>
          </button>
        </div>
      </div>

      {exportError && (
        <div
          role="alert"
          className="p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-[#DC2626] print:hidden"
        >
          {exportError}
        </div>
      )}

      {/* Printable Report Sheet */}
      <article className="bg-white border border-slate-200 rounded-lg p-6 sm:p-8 space-y-8 print:border-0 print:p-0">
        {/* Report Title & Guardrail Header */}
        <header className="pb-5 border-b border-slate-200 space-y-3">
          <div className="text-xs font-mono text-slate-500">
            {APP_CONFIG.guardrails.conceptNotice}
          </div>
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
            <div>
              <h2 className="text-xl font-bold text-[#0F172A]">
                ClinIQ AI — Data Quality & Human Review Report
              </h2>
              <div className="text-xs text-slate-600 mt-1">
                Dataset: {run.source_label}
              </div>
            </div>
            <div className="text-xs font-mono tabular-nums text-slate-500 sm:text-right">
              <div>Run ID: {run.run_id}</div>
              <div>Created by: {run.created_by}</div>
            </div>
          </div>
        </header>

        {/* Summary Metrics Grid */}
        <section className="grid grid-cols-2 sm:grid-cols-4 gap-4 pb-6 border-b border-slate-200 text-xs">
          <div>
            <div className="text-slate-500">Potential flags</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] mt-1">
              {run.kpis.potential_flags}
            </div>
            <div className="text-slate-500 font-mono tabular-nums mt-0.5">
              {run.kpis.high_priority}H · {run.kpis.medium_priority}M · {run.kpis.low_priority}L
            </div>
          </div>
          <div>
            <div className="text-slate-500">Confirmed</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#0D9488] mt-1">
              {run.kpis.confirmed_count}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Needs follow-up</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-[#D97706] mt-1">
              {run.kpis.needs_follow_up_count}
            </div>
          </div>
          <div>
            <div className="text-slate-500">Dismissed / Open</div>
            <div className="text-2xl font-bold font-mono tabular-nums text-slate-700 mt-1">
              {run.kpis.dismissed_count} /{' '}
              {run.kpis.potential_flags - run.kpis.reviewed_count}
            </div>
          </div>
        </section>

        {/* Executive Summary */}
        {run.executive_summary && (
          <section className="space-y-3 pb-6 border-b border-slate-200">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Executive Quality Summary
              </h3>
              <span className="text-xs font-medium text-amber-800">
                {APP_CONFIG.guardrails.aiTransparencyLabel}
              </span>
            </div>
            <p className="text-sm text-slate-700 leading-relaxed">
              {run.executive_summary.overview}
            </p>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs text-slate-600">
              <div>
                <div className="font-semibold text-[#0F172A] mb-1">Key themes</div>
                <ul className="list-disc pl-4 space-y-1">
                  {run.executive_summary.key_themes.map((t, i) => (
                    <li key={i}>{t}</li>
                  ))}
                </ul>
              </div>
              <div>
                <div className="font-semibold text-[#0F172A] mb-1">
                  Top review priorities
                </div>
                <ul className="list-disc pl-4 space-y-1">
                  {run.executive_summary.top_review_priorities.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
            </div>
          </section>
        )}

        {/* Complete Findings & Decisions Register */}
        <section className="space-y-3">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Findings & Reviewer Sign-Off Register ({run.findings.length})
            </h3>
            <span className="text-xs text-slate-500 print:hidden">
              Click any row to update decision
            </span>
          </div>

          <div className="overflow-x-auto border border-slate-200 rounded-md">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-3">Severity</th>
                  <th className="py-2.5 px-3">Subject</th>
                  <th className="py-2.5 px-3">Category / Rule</th>
                  <th className="py-2.5 px-3">Grounded Summary</th>
                  <th className="py-2.5 px-3">Decision & Reviewer Note</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-200 align-top">
                {run.findings.map((finding) => (
                  <tr
                    key={finding.finding_id}
                    onClick={() => onSelectFinding(finding.finding_id)}
                    className="hover:bg-slate-50 cursor-pointer"
                  >
                    <td className="py-3 px-3 whitespace-nowrap">
                      <span className={severityClass(finding.severity)}>
                        {finding.severity}
                      </span>
                    </td>
                    <td className="py-3 px-3 font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                      {finding.subject_id}
                    </td>
                    <td className="py-3 px-3 min-w-[150px]">
                      <div className="font-medium text-slate-900">
                        {finding.category}
                      </div>
                      <div className="font-mono text-[11px] text-slate-500">
                        {finding.rule_id}
                      </div>
                    </td>
                    <td className="py-3 px-3 max-w-sm text-slate-700 leading-relaxed">
                      {finding.explanation?.explanation.plain_english_summary ??
                        finding.evidence_summary}
                    </td>
                    <td className="py-3 px-3 min-w-[180px] space-y-1">
                      <div className="font-semibold text-[#0F172A]">
                        {readableStatus(finding.status)}
                      </div>
                      {finding.latest_review ? (
                        <>
                          <div className="text-slate-600">
                            {finding.latest_review.note || 'No note recorded.'}
                          </div>
                          <div className="font-mono text-[11px] text-slate-400">
                            {finding.latest_review.reviewed_by}
                          </div>
                        </>
                      ) : (
                        <div className="text-slate-400">Pending human review</div>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      </article>
    </div>
  );
}

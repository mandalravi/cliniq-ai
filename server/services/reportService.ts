/**
 * Review-Ready JSON & CSV Report Export Service.
 *
 * Feature Overview:
 * Compiles an `AnalysisRun`—including KPIs, executive summary, machine evidence,
 * grounded Gemini 4 explanations, `gemini-decision-1` triage scores, and append-only
 * human reviewer decisions—into either a structured JSON manifest or a formula-safe
 * RFC-4180 CSV file for `GET /api/runs/:id/report?format=csv`.
 *
 * Use Cases:
 * 1. Regulatory / QA Handoff: Exporting confirmed, dismissed, and follow-up decisions
 *    alongside reviewer timestamps and notes.
 * 2. Automated Integration: Returning structured JSON reports for downstream systems.
 */

import { SERVER_CONFIG } from '../config/serverConfig';
import { AnalysisRun } from '../types/clinicalTypes';
import { logServerCall } from '../utils/serverLogger';
import { serializeCsv } from './csvParser';

/**
 * Formats an analysis run into a downloadable RFC-4180 CSV review report.
 *
 * @param run - Completed `AnalysisRun` including any human review records.
 * @returns UTF-8 CSV report text.
 */
export function buildRunCsvReport(run: AnalysisRun): string {
  logServerCall('reportService.buildRunCsvReport', {
    run_id: run.run_id,
    findingCount: run.findings.length,
  });

  const headers = [
    'run_id',
    'finding_id',
    'subject_id',
    'severity',
    'category',
    'rule_id',
    'detection_method',
    'machine_evidence',
    'triage_urgency_score',
    'ai_summary',
    'ai_confidence',
    'ai_grounding_valid',
    'suggested_next_checks',
    'human_decision',
    'reviewer_note',
    'reviewed_by',
    'reviewed_at',
    'notice',
  ];

  const rows = run.findings.map((f) => [
    run.run_id,
    f.finding_id,
    f.subject_id,
    f.severity,
    f.category,
    f.rule_id,
    f.detection_method,
    f.evidence_summary,
    f.explanation?.gating ? f.explanation.gating.urgency_score : '',
    f.explanation?.explanation.plain_english_summary ?? '',
    f.explanation?.explanation.confidence ?? '',
    f.explanation ? String(f.explanation.is_valid) : '',
    f.explanation?.explanation.suggested_next_checks.join(' | ') ?? '',
    f.latest_review?.decision ?? 'Open',
    f.latest_review?.note ?? '',
    f.latest_review?.reviewed_by ?? '',
    f.latest_review?.reviewed_at ?? '',
    SERVER_CONFIG.guardrails.conceptNotice,
  ]);

  return serializeCsv(headers, rows, true);
}

/**
 * Builds the structured JSON review manifest for `GET /api/runs/:id/report?format=json`.
 *
 * @param run - Completed `AnalysisRun`.
 * @returns Portable JSON report payload.
 */
export function buildRunJsonReport(run: AnalysisRun): Record<string, unknown> {
  logServerCall('reportService.buildRunJsonReport', { run_id: run.run_id });
  return {
    notice: SERVER_CONFIG.guardrails.conceptNotice,
    ai_transparency: SERVER_CONFIG.guardrails.aiTransparencyLabel,
    exported_at: new Date().toISOString(),
    run_id: run.run_id,
    batch_id: run.batch_id,
    source_label: run.source_label,
    dataset_counts: run.dataset_counts,
    kpis: run.kpis,
    executive_summary: run.executive_summary,
    findings: run.findings,
  };
}

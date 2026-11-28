/**
 * Screen 5 — Slide-Over Finding Detail Drawer with Longitudinal Chart & Human Review.
 *
 * Feature Overview:
 * Opens over the right side of the workspace whenever a clinical reviewer clicks a
 * finding from the Quality Dashboard or Findings Queue. Displays:
 *   1. Subject & Rule Header with Previous/Next finding stepping and Escape-key close.
 *   2. Longitudinal Laboratory Trajectory Chart (`SubjectLabChart`) loaded on demand
 *      from `GET /api/runs/:runId/subjects/:subjectId/labs`, automatically targeting the
 *      flagged analyte (`alt`, `ast`, `potassium`, `hemoglobin`, etc.).
 *   3. Exact Machine Evidence Table (`field`, `value`, `expected`, `source_row`).
 *   4. Grounded Gemini 4 Explanation Card with mandatory `"AI-generated - verify with
 *      a domain expert"` disclosure, `gemini-decision-1` urgency gating telemetry
 *      (urgency score, immediate-review probability, latency, `0` output tokens),
 *      SHA-256 cache hit indicator, citation grounding status, `why_it_may_matter`,
 *      `suggested_next_checks`, `assumptions_or_limits`, and `evidence_cited`.
 *   5. Human-in-the-Loop Review Form (`Confirm`, `Dismiss`, `Needs follow-up` + note)
 *      backed by `POST /api/findings/:id/review` and a chronological Audit Trail.
 *
 * Use Cases:
 * 1. Cross-Signal Investigation: Inspecting `PT-1048` rising ALT (`25 -> 295 U/L`)
 *    alongside AE `AE-001` (`ALT increased`, drug-related) before confirming the flag.
 * 2. Audit-Ready Sign-Off: Recording clinical review decisions with timestamped notes
 *    that immediately recalculate dashboard KPIs and populate the exported Review Report.
 */

import {
  AlertTriangle,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Sparkles,
  X,
} from 'lucide-react';
import { FormEvent, useEffect, useMemo, useState } from 'react';
import {
  type AdverseEventRecord,
  ClinicalSeverity,
  type EnrichedFinding,
  type LabRecord,
  ReviewDecision,
  type ReviewRecord,
  type RunKpis,
  type SubjectRecord,
} from '../../server/types/clinicalTypes';
import { APP_CONFIG } from '../config/appConfig';
import {
  CliniqApiError,
  fetchSubjectLabs,
  submitFindingReview,
} from '../services/cliniqApiClient';
import { logFunctionCall } from '../utils/logger';
import { SubjectLabChart } from './SubjectLabChart';

interface FindingDetailDrawerProps {
  token: string;
  runId: string;
  finding: EnrichedFinding | null;
  findingIndex: number;
  totalFindings: number;
  onClose: () => void;
  onStepFinding: (direction: 'prev' | 'next') => void;
  onReviewSaved: (
    updatedFinding: EnrichedFinding,
    review: ReviewRecord,
    kpis: RunKpis,
  ) => void;
}

const DECISIONS: ReviewDecision[] = [
  ReviewDecision.Confirm,
  ReviewDecision.Dismiss,
  ReviewDecision.NeedsFollowUp,
];

/**
 * Infers the most relevant lab analyte name to plot in `SubjectLabChart` based on the
 * finding's evidence fields and available lab records.
 *
 * @param finding - Active enriched finding.
 * @param labs - Longitudinal lab records for the finding's subject.
 * @returns Analyte test name (e.g. `'alt'`, `'ast'`, `'potassium'`, `'hemoglobin'`) or null.
 */
function inferChartAnalyte(
  finding: EnrichedFinding,
  labs: LabRecord[],
): string | null {
  const knownTests = Array.from(
    new Set(labs.map((l) => l.test_name.toLowerCase())),
  );
  const evidenceText = [
    finding.evidence_summary,
    ...finding.evidence.map((e) => `${e.field} ${String(e.value ?? '')} ${e.expected}`),
  ]
    .join(' ')
    .toLowerCase();

  for (const test of knownTests) {
    if (evidenceText.includes(test)) {
      return test;
    }
  }
  if (knownTests.includes('alt')) {
    return 'alt';
  }
  return knownTests[0] ?? null;
}

/**
 * Formats an ISO timestamp into a clean UTC/local clinical review timestamp.
 *
 * @param iso - ISO 8601 date-time string.
 * @returns Human-readable timestamp string.
 */
function formatTimestamp(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) {
    return iso;
  }
  return date.toLocaleString(undefined, {
    year: 'numeric',
    month: 'short',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
  });
}

/**
 * Renders the Finding Detail slide-over drawer (Screen 5).
 *
 * @param props - Auth token, run ID, selected finding, navigation, and review callback.
 * @returns Slide-over drawer modal or null when no finding is selected.
 */
export function FindingDetailDrawer({
  token,
  runId,
  finding,
  findingIndex,
  totalFindings,
  onClose,
  onStepFinding,
  onReviewSaved,
}: FindingDetailDrawerProps) {
  const [subjectData, setSubjectData] = useState<{
    subject: SubjectRecord | null;
    labs: LabRecord[];
    adverse_events: AdverseEventRecord[];
  } | null>(null);
  const [loadingLabs, setLoadingLabs] = useState(false);
  const [decision, setDecision] = useState<ReviewDecision>(ReviewDecision.Confirm);
  const [note, setNote] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [saveMessage, setSaveMessage] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  useEffect(() => {
    if (!finding) {
      return;
    }
    setDecision(finding.latest_review?.decision ?? ReviewDecision.Confirm);
    setNote('');
    setSaveMessage(null);
    setSaveError(null);

    let cancelled = false;
    setLoadingLabs(true);
    fetchSubjectLabs(token, runId, finding.subject_id)
      .then((data) => {
        if (!cancelled) {
          setSubjectData(data);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setSubjectData(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingLabs(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [token, runId, finding?.finding_id]);

  useEffect(() => {
    if (!finding) {
      return;
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [finding, onClose]);

  const chartAnalyte = useMemo(() => {
    if (!finding || !subjectData?.labs.length) {
      return null;
    }
    return inferChartAnalyte(finding, subjectData.labs);
  }, [finding, subjectData]);

  if (!finding) {
    return null;
  }

  /**
   * Submits a human-in-the-loop review decision and note for the currently open finding.
   *
   * @param event - Form submission event.
   */
  const handleSubmitReview = async (event: FormEvent) => {
    event.preventDefault();
    logFunctionCall('FindingDetailDrawer.handleSubmitReview', {
      findingId: finding.finding_id,
      decision,
    });
    setSubmitting(true);
    setSaveError(null);
    setSaveMessage(null);
    try {
      const result = await submitFindingReview(
        token,
        finding.finding_id,
        decision,
        note.trim(),
      );
      setNote('');
      setSaveMessage(`Saved "${decision}" review decision.`);
      onReviewSaved(result.finding, result.review, result.kpis);
    } catch (err: unknown) {
      if (err instanceof CliniqApiError) {
        setSaveError(err.message);
      } else {
        setSaveError('Unable to save review decision. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const severityColor =
    finding.severity === ClinicalSeverity.High
      ? 'text-[#DC2626]'
      : finding.severity === ClinicalSeverity.Medium
        ? 'text-[#D97706]'
        : 'text-[#2563EB]';

  const explanationRec = finding.explanation;
  const gating = explanationRec?.gating ?? null;

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end print:hidden"
      role="dialog"
      aria-modal="true"
      aria-label={`Finding details for ${finding.subject_id}`}
    >
      <div
        className="fixed inset-0 bg-slate-900/40"
        onClick={onClose}
        aria-hidden="true"
      />

      <aside className="relative z-10 w-full max-w-2xl bg-white h-full border-l border-slate-200 flex flex-col overflow-hidden">
        {/* Sticky Drawer Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 shrink-0 bg-white">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs">
              <span className={`font-semibold ${severityColor}`}>
                {finding.severity} severity
              </span>
              <span className="text-slate-300">·</span>
              <span className="font-mono font-semibold text-[#0F172A]">
                {finding.subject_id}
              </span>
              <span className="text-slate-300">·</span>
              <span className="font-mono text-slate-500">{finding.rule_id}</span>
            </div>
            <h2 className="text-base font-bold text-[#0F172A] truncate">
              {finding.category}
            </h2>
          </div>

          <div className="flex items-center gap-1.5 shrink-0">
            <span className="text-xs font-mono tabular-nums text-slate-400 mr-1">
              {findingIndex + 1}/{totalFindings}
            </span>
            <button
              type="button"
              onClick={() => onStepFinding('prev')}
              disabled={findingIndex <= 0}
              aria-label="Previous finding"
              className="inline-flex items-center justify-center w-8 h-8 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={() => onStepFinding('next')}
              disabled={findingIndex >= totalFindings - 1}
              aria-label="Next finding"
              className="inline-flex items-center justify-center w-8 h-8 border border-slate-200 rounded-md text-slate-600 hover:bg-slate-50 disabled:opacity-30 cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" aria-hidden="true" />
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close finding drawer"
              className="inline-flex items-center justify-center w-8 h-8 ml-1 rounded-md text-slate-500 hover:text-slate-900 hover:bg-slate-100 cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Scrollable Content */}
        <div className="flex-1 overflow-y-auto px-6 py-6 space-y-6">
          {/* Subject Context Strip */}
          {subjectData?.subject && (
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-600 pb-4 border-b border-slate-100 font-mono tabular-nums">
              <span>Site: {subjectData.subject.site_id}</span>
              <span>·</span>
              <span>Arm: {subjectData.subject.arm}</span>
              <span>·</span>
              <span>Enrolled: {subjectData.subject.enrol_date}</span>
              <span>·</span>
              <span>
                Cohort: {subjectData.subject.age_group} / {subjectData.subject.sex}
              </span>
            </div>
          )}

          {/* Longitudinal Lab Trajectory Chart */}
          {!loadingLabs && subjectData && chartAnalyte && (
            <SubjectLabChart
              subjectId={finding.subject_id}
              testName={chartAnalyte}
              labs={subjectData.labs}
              adverseEvents={subjectData.adverse_events}
            />
          )}

          {/* Grounded Gemini 4 Explanation Card */}
          <section className="border border-slate-200 rounded-md p-5 space-y-4 bg-white">
            <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
              <div className="flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Grounded AI Explanation
                </h3>
              </div>
              <span className="text-xs font-medium text-amber-800">
                {APP_CONFIG.guardrails.aiTransparencyLabel}
              </span>
            </div>

            {explanationRec ? (
              <div className="space-y-4">
                {!explanationRec.is_valid && (
                  <div className="p-3 bg-amber-50 border border-amber-200 rounded-md text-xs text-amber-900 flex items-start gap-2">
                    <AlertTriangle
                      className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5"
                      aria-hidden="true"
                    />
                    <div>
                      <div className="font-semibold">Evidence grounding safeguard triggered</div>
                      <div>{explanationRec.grounding_notes.join(' ')}</div>
                    </div>
                  </div>
                )}

                <p className="text-sm text-slate-800 leading-relaxed font-medium">
                  {explanationRec.explanation.plain_english_summary}
                </p>

                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[#0F172A]">
                    Why it may matter
                  </div>
                  <p className="text-xs text-slate-600 leading-relaxed">
                    {explanationRec.explanation.why_it_may_matter}
                  </p>
                </div>

                {explanationRec.explanation.suggested_next_checks.length > 0 && (
                  <div className="space-y-1.5">
                    <div className="text-xs font-semibold text-[#0F172A]">
                      Suggested next checks
                    </div>
                    <ul className="list-disc pl-4 space-y-1 text-xs text-slate-700 leading-relaxed">
                      {explanationRec.explanation.suggested_next_checks.map(
                        (check, idx) => (
                          <li key={idx}>{check}</li>
                        ),
                      )}
                    </ul>
                  </div>
                )}

                <div className="space-y-1">
                  <div className="text-xs font-semibold text-[#0F172A]">
                    Assumptions & limitations
                  </div>
                  <p className="text-xs text-slate-500 leading-relaxed">
                    {explanationRec.explanation.assumptions_or_limits}
                  </p>
                </div>

                {explanationRec.explanation.evidence_cited.length > 0 && (
                  <div className="space-y-1">
                    <div className="text-xs font-semibold text-[#0F172A]">
                      Evidence cited
                    </div>
                    <div className="text-xs font-mono text-slate-600 leading-relaxed">
                      {explanationRec.explanation.evidence_cited.join(' · ')}
                    </div>
                  </div>
                )}

                {/* Gating & Verification Metadata */}
                <div className="pt-3 border-t border-slate-100 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] font-mono tabular-nums text-slate-500">
                  <span className="inline-flex items-center gap-1 text-[#0D9488] font-sans font-medium">
                    <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                    {explanationRec.is_valid
                      ? 'Citation check passed'
                      : 'Fallback safe response'}
                  </span>
                  <span>Model: {explanationRec.model_id}</span>
                  <span>Confidence: {explanationRec.explanation.confidence}</span>
                  <span>Cache: {explanationRec.cache_hit ? 'SHA-256 hit' : 'Live call'}</span>
                  {gating && (
                    <>
                      <span>
                        {gating.model}: urgency {gating.urgency_score.toFixed(2)}/5 (
                        {gating.top_urgency_label})
                      </span>
                      <span>
                        Immediate review: {Math.round(gating.immediate_review_probability * 100)}%
                      </span>
                      <span>
                        {gating.latency_ms}ms · {gating.total_output_tokens} output tokens
                      </span>
                    </>
                  )}
                </div>
              </div>
            ) : (
              <p className="text-xs text-slate-500">
                No AI explanation record available for this finding.
              </p>
            )}
          </section>

          {/* Machine Evidence Table */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Machine Evidence ({finding.evidence.length} records)
              </h3>
              <span className="text-xs font-mono text-slate-500">
                {finding.detection_method}
              </span>
            </div>

            <div className="border border-slate-200 rounded-md overflow-hidden">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] font-semibold text-slate-500 uppercase tracking-wider">
                    <th className="py-2.5 px-3">Field</th>
                    <th className="py-2.5 px-3">Observed</th>
                    <th className="py-2.5 px-3">Expected</th>
                    <th className="py-2.5 px-3 text-right">Row</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200">
                  {finding.evidence.map((item, idx) => (
                    <tr key={`${item.field}-${item.source_row}-${idx}`}>
                      <td className="py-2.5 px-3 font-mono text-slate-700">
                        {item.field}
                      </td>
                      <td className="py-2.5 px-3 font-mono font-semibold text-[#0F172A]">
                        {item.value === null ? 'null' : String(item.value)}
                      </td>
                      <td className="py-2.5 px-3 text-slate-600">{item.expected}</td>
                      <td className="py-2.5 px-3 text-right font-mono tabular-nums text-slate-500">
                        {item.source_row}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </section>

          {/* Human-in-the-Loop Review Decision Form */}
          <section className="border border-slate-200 rounded-md p-5 bg-slate-50/50 space-y-4">
            <div className="space-y-0.5">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Human Reviewer Decision
              </h3>
              <p className="text-xs text-slate-500">
                Decisions are appended to an immutable review audit trail for clinical QA sign-off.
              </p>
            </div>

            {saveError && (
              <div
                role="alert"
                className="p-3 bg-red-50 border border-red-200 rounded-md text-xs text-[#DC2626]"
              >
                {saveError}
              </div>
            )}

            {saveMessage && (
              <div className="p-3 bg-teal-50 border border-teal-200 rounded-md text-xs text-[#0D9488] flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 shrink-0" aria-hidden="true" />
                <span>{saveMessage}</span>
              </div>
            )}

            <form onSubmit={handleSubmitReview} className="space-y-3.5">
              <div
                role="radiogroup"
                aria-label="Clinical review decision"
                className="grid grid-cols-3 gap-2"
              >
                {DECISIONS.map((opt) => {
                  const selected = decision === opt;
                  return (
                    <button
                      key={opt}
                      type="button"
                      role="radio"
                      aria-checked={selected}
                      onClick={() => setDecision(opt)}
                      className={`px-3 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                        selected
                          ? 'bg-[#0F172A] text-white border-[#0F172A]'
                          : 'bg-white text-slate-700 border-slate-300 hover:bg-slate-50'
                      }`}
                    >
                      {opt}
                    </button>
                  );
                })}
              </div>

              <div className="space-y-1.5">
                <label
                  htmlFor="review-note-input"
                  className="block text-xs font-medium text-slate-700"
                >
                  Clinical QA review note
                </label>
                <textarea
                  id="review-note-input"
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Document source verification step, site query ID, or medical monitor escalation note..."
                  className="w-full px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0D9488]"
                />
              </div>

              <div className="flex justify-end">
                <button
                  type="submit"
                  disabled={submitting}
                  className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
                >
                  <span>{submitting ? 'Saving decision...' : 'Save Review Decision'}</span>
                </button>
              </div>
            </form>
          </section>

          {/* Audit Trail */}
          <section className="space-y-2.5">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Review Audit Trail ({finding.reviews.length})
            </h3>
            {finding.reviews.length === 0 ? (
              <p className="text-xs text-slate-500">
                No reviewer decisions recorded yet for this finding.
              </p>
            ) : (
              <ol className="space-y-2.5">
                {finding.reviews.map((rev) => (
                  <li
                    key={rev.review_id}
                    className="border border-slate-200 rounded-md p-3.5 bg-white text-xs space-y-1"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-[#0F172A]">
                        {rev.decision}
                      </span>
                      <span className="font-mono text-[11px] text-slate-500">
                        {formatTimestamp(rev.reviewed_at)}
                      </span>
                    </div>
                    <div className="text-slate-600 leading-relaxed">
                      {rev.note || 'No additional note provided.'}
                    </div>
                    <div className="text-[11px] font-mono text-slate-400">
                      Reviewed by {rev.reviewed_by} · {rev.review_id}
                    </div>
                  </li>
                ))}
              </ol>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}

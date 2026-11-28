/**
 * Screen 3 — Executive Clinical Trial Data Quality Dashboard.
 *
 * Feature Overview:
 * Surfaces the high-level quality posture of the active ClinIQ AI analysis run with a
 * 4-column executive KPI strip (`Potential flags`, `High priority`, `For review`, and
 * `Reviewed`), an interactive horizontal category breakdown chart, severity distribution
 * metrics, the Gemini 4 executive run summary (clearly labeled `"AI-generated - verify
 * with a domain expert"`), and a High-Priority Triage Spotlight highlighting urgent
 * findings such as `PT-1048` cross-signal hepatic correlation.
 *
 * Use Cases:
 * 1. Executive Oversight: Rapidly gauging trial batch cleanliness, severity mix, and
 *    human review completion rate immediately after analysis.
 * 2. Drill-Down Triage: Clicking any category bar to jump directly to the filtered
 *    Findings Queue, or clicking a high-priority spotlight row to inspect evidence in
 *    the Finding Detail Drawer.
 */

import { ArrowRight, CheckCircle2, Sparkles } from 'lucide-react';
import {
  type AnalysisRun,
  ClinicalSeverity,
  type EnrichedFinding,
} from '../../server/types/clinicalTypes';
import { APP_CONFIG } from '../config/appConfig';
import { logFunctionCall } from '../utils/logger';

interface DashboardPageProps {
  run: AnalysisRun;
  onSelectFinding: (findingId: string) => void;
  onNavigateFindings: (filter?: { severity?: ClinicalSeverity; category?: string }) => void;
  onNavigateReport: () => void;
}

/**
 * Formats a finding's review status into clean clinical wording.
 *
 * @param status - Machine status enum string.
 * @returns Human-readable clinical review status label.
 */
function formatReviewStatus(status: EnrichedFinding['status']): string {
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
 * Renders the Executive Quality Dashboard screen (Screen 3).
 *
 * @param props - Active analysis run and drill-down navigation callbacks.
 * @returns Dashboard layout with KPIs, category chart, AI summary, and high-priority triage list.
 */
export function DashboardPage({
  run,
  onSelectFinding,
  onNavigateFindings,
  onNavigateReport,
}: DashboardPageProps) {
  const { kpis, category_breakdown: categories, executive_summary: summary } = run;
  const maxCategoryCount = Math.max(1, ...categories.map((c) => c.count));
  const highFindings = run.findings.filter(
    (f) => f.severity === ClinicalSeverity.High,
  );
  const reviewPct =
    kpis.potential_flags > 0
      ? Math.round((kpis.reviewed_count / kpis.potential_flags) * 100)
      : 0;

  return (
    <div className="space-y-8">
      {/* Header Row */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Quality Dashboard
          </h1>
          <div className="text-xs text-slate-500 font-mono tabular-nums flex flex-wrap items-center gap-x-2 gap-y-1">
            <span>{run.source_label}</span>
            <span>·</span>
            <span>{run.dataset_counts.subjects} subjects</span>
            <span>·</span>
            <span>{run.dataset_counts.labs.toLocaleString()} labs</span>
            <span>·</span>
            <span>{run.dataset_counts.adverse_events} adverse events</span>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="button"
            onClick={() => {
              logFunctionCall('DashboardPage.openAllFindings', { runId: run.run_id });
              onNavigateFindings();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0F172A] hover:bg-slate-800 rounded-md transition-colors cursor-pointer"
          >
            <span>Open Findings Queue</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() => {
              logFunctionCall('DashboardPage.openReport', { runId: run.run_id });
              onNavigateReport();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer"
          >
            <span>Review Report</span>
          </button>
        </div>
      </div>

      {/* 4-Column Executive KPI Strip */}
      <section
        aria-label="Run key performance indicators"
        className="grid grid-cols-2 xl:grid-cols-4 gap-4"
      >
        <button
          type="button"
          onClick={() => onNavigateFindings()}
          className="text-left bg-white border border-slate-200 hover:border-slate-300 rounded-lg p-5 space-y-2 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-500">Potential flags</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[#0F172A]">
            {kpis.potential_flags}
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            {kpis.high_priority} High · {kpis.medium_priority} Med · {kpis.low_priority} Low
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateFindings({ severity: ClinicalSeverity.High })}
          className="text-left bg-white border border-slate-200 hover:border-red-300 rounded-lg p-5 space-y-2 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-500">High priority</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[#DC2626]">
            {kpis.high_priority}
          </div>
          <div className="text-xs text-slate-500">
            Immediate safety & integrity triage
          </div>
        </button>

        <button
          type="button"
          onClick={() => onNavigateFindings({ severity: ClinicalSeverity.Medium })}
          className="text-left bg-white border border-slate-200 hover:border-amber-300 rounded-lg p-5 space-y-2 transition-colors cursor-pointer"
        >
          <div className="text-xs text-slate-500">For review (Med + Low)</div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[#D97706]">
            {kpis.for_review}
          </div>
          <div className="text-xs text-slate-500 font-mono tabular-nums">
            {kpis.medium_priority} Medium · {kpis.low_priority} Low
          </div>
        </button>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-2">
          <div className="flex items-center justify-between text-xs text-slate-500">
            <span>Reviewed progress</span>
            <span className="font-mono tabular-nums text-[#0D9488] font-medium">
              {reviewPct}%
            </span>
          </div>
          <div className="text-3xl font-bold font-mono tabular-nums text-[#0F172A]">
            {kpis.reviewed_count}
            <span className="text-lg font-normal text-slate-400">
              /{kpis.potential_flags}
            </span>
          </div>
          <div className="w-full h-1.5 bg-slate-100 rounded-sm overflow-hidden">
            <div
              className="h-full bg-[#0D9488] transition-all duration-300"
              style={{ width: `${reviewPct}%` }}
            />
          </div>
        </div>
      </section>

      {/* Main Analytics Split: Category Breakdown + Gemini Executive Summary */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        {/* Left: Category Breakdown & Severity Distribution */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-6">
          <div className="space-y-1">
            <h2 className="text-base font-semibold text-[#0F172A]">
              Flags by Quality Category
            </h2>
            <p className="text-xs text-slate-500">
              Select a category bar to filter the Findings Queue.
            </p>
          </div>

          <div className="space-y-3.5">
            {categories.map((item) => {
              const widthPct = Math.round((item.count / maxCategoryCount) * 100);
              return (
                <button
                  key={item.category}
                  type="button"
                  onClick={() => {
                    logFunctionCall('DashboardPage.filterByCategory', {
                      category: item.category,
                    });
                    onNavigateFindings({ category: item.category });
                  }}
                  className="w-full text-left group space-y-1.5 cursor-pointer"
                >
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-700 group-hover:text-[#0D9488] transition-colors">
                      {item.category}
                    </span>
                    <span className="font-mono tabular-nums text-slate-600">
                      {item.count}
                    </span>
                  </div>
                  <div className="w-full h-2 bg-slate-100 rounded-sm overflow-hidden">
                    <div
                      className="h-full bg-[#0F172A] group-hover:bg-[#0D9488] transition-colors"
                      style={{ width: `${widthPct}%` }}
                    />
                  </div>
                </button>
              );
            })}
          </div>

          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <div className="text-xs font-semibold text-[#0F172A]">
              Severity Mix & Human Decisions
            </div>
            <div className="flex w-full h-2.5 rounded-sm overflow-hidden bg-slate-100">
              {kpis.potential_flags > 0 && (
                <>
                  <div
                    className="bg-[#DC2626]"
                    style={{
                      width: `${(kpis.high_priority / kpis.potential_flags) * 100}%`,
                    }}
                    title={`High: ${kpis.high_priority}`}
                  />
                  <div
                    className="bg-[#D97706]"
                    style={{
                      width: `${(kpis.medium_priority / kpis.potential_flags) * 100}%`,
                    }}
                    title={`Medium: ${kpis.medium_priority}`}
                  />
                  <div
                    className="bg-[#2563EB]"
                    style={{
                      width: `${(kpis.low_priority / kpis.potential_flags) * 100}%`,
                    }}
                    title={`Low: ${kpis.low_priority}`}
                  />
                </>
              )}
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-mono tabular-nums text-slate-600">
              <span>Confirmed: {kpis.confirmed_count}</span>
              <span>Dismissed: {kpis.dismissed_count}</span>
              <span>Follow-up: {kpis.needs_follow_up_count}</span>
              <span>Cache hits: {kpis.cache_hits}</span>
            </div>
          </div>
        </section>

        {/* Right: Gemini 4 Executive Run Summary */}
        <section className="xl:col-span-7 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-4 border-b border-slate-200">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0D9488]" aria-hidden="true" />
              <h2 className="text-base font-semibold text-[#0F172A]">
                Executive Quality Summary
              </h2>
            </div>
            <span className="text-xs font-medium text-amber-800">
              {APP_CONFIG.guardrails.aiTransparencyLabel}
            </span>
          </div>

          {summary ? (
            <div className="space-y-5">
              <p className="text-sm text-slate-700 leading-relaxed">
                {summary.overview}
              </p>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#0F172A]">
                    Key Quality Themes
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed list-disc pl-4">
                    {summary.key_themes.map((theme, idx) => (
                      <li key={idx}>{theme}</li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2">
                  <h3 className="text-xs font-semibold text-[#0F172A]">
                    Top Review Priorities
                  </h3>
                  <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed list-disc pl-4">
                    {summary.top_review_priorities.map((priority, idx) => (
                      <li key={idx}>{priority}</li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="pt-4 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-slate-500">
                <span>{summary.limitations_note}</span>
                <span className="font-mono shrink-0">{summary.model_id}</span>
              </div>
            </div>
          ) : (
            <p className="text-sm text-slate-500">
              Executive summary unavailable for this analysis run.
            </p>
          )}
        </section>
      </div>

      {/* High-Priority Triage Spotlight */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              High-Priority Findings Requiring Immediate Review
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Click any finding to open machine evidence, longitudinal lab trajectory, and review sign-off.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigateFindings({ severity: ClinicalSeverity.High })}
            className="text-xs font-medium text-[#0D9488] hover:underline cursor-pointer"
          >
            View all in Findings Queue
          </button>
        </div>

        <div className="divide-y divide-slate-200">
          {highFindings.map((finding) => {
            const gatingScore = finding.explanation?.gating?.urgency_score;
            return (
              <button
                key={finding.finding_id}
                type="button"
                onClick={() => {
                  logFunctionCall('DashboardPage.selectHighFinding', {
                    findingId: finding.finding_id,
                    subjectId: finding.subject_id,
                  });
                  onSelectFinding(finding.finding_id);
                }}
                className="w-full text-left px-6 py-4 hover:bg-slate-50/80 transition-colors cursor-pointer flex flex-col lg:flex-row lg:items-center justify-between gap-3"
              >
                <div className="space-y-1 min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs">
                    <span className="font-semibold text-[#DC2626]">High</span>
                    <span className="text-slate-300">·</span>
                    <span className="font-mono font-semibold text-[#0F172A]">
                      {finding.subject_id}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="font-medium text-slate-800">
                      {finding.category}
                    </span>
                    <span className="text-slate-300">·</span>
                    <span className="font-mono text-slate-500">
                      {finding.rule_id}
                    </span>
                  </div>
                  <p className="text-sm text-slate-700 leading-relaxed line-clamp-2">
                    {finding.explanation?.explanation.plain_english_summary ??
                      finding.evidence_summary}
                  </p>
                </div>

                <div className="flex items-center gap-5 shrink-0 text-xs font-mono tabular-nums">
                  {typeof gatingScore === 'number' && (
                    <span className="text-slate-500">
                      Urgency {gatingScore.toFixed(1)}/5
                    </span>
                  )}
                  <span
                    className={`inline-flex items-center gap-1 font-sans font-medium ${
                      finding.status === 'open'
                        ? 'text-slate-500'
                        : 'text-[#0D9488]'
                    }`}
                  >
                    {finding.status !== 'open' && (
                      <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                    )}
                    {formatReviewStatus(finding.status)}
                  </span>
                  <ArrowRight className="w-4 h-4 text-slate-400" aria-hidden="true" />
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

/**
 * Deterministic Rules, Statistical Anomaly Detectors & 12 Ground-Truth Signals View.
 *
 * Feature Overview:
 * Documents the complete Sprint 2 detection engine (`backend/app/services/rules.py` and
 * `backend/app/services/anomaly.py`) alongside the 12 planted anomalies in
 * `data/sample/ground_truth.csv` (4 High, 5 Medium, 3 Low). Includes live severity and
 * detector-method filtering, clickable file jumps, and copyable JSON output contracts
 * (`FindingRecord` and Gemini 4 `response_schema`).
 *
 * Use Cases:
 * 1. Rule Specification Review: Auditing logic and severity mapping for all 8 deterministic
 *    rules and 3 statistical/cross-signal detectors.
 * 2. Test Assertion Verification: Checking the exact 12 `(subject_id, rule_id, severity)`
 *    ground-truth targets asserted by `backend/tests/test_detection.py`.
 * 3. Schema Reference: Copying exact JSON contracts for `FindingRecord` and `explain.py`.
 */

import { ArrowUpRight, Check, Copy } from 'lucide-react';
import { useMemo, useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import {
  DETECTION_RULES,
  FINDING_RECORD_SCHEMA,
  GEMINI_EXPLANATION_SCHEMA,
  GROUND_TRUTH_FLAGS,
} from '../data/detectionRulesData';
import { SeverityLevel } from '../types/projectDocs';
import { logFunctionCall } from '../utils/logger';
import { copyTextToClipboard } from '../utils/markdownGenerator';

interface DetectionCatalogViewProps {
  onJumpToFile: (path: string) => void;
}

const SEVERITY_TEXT_CLASS: Record<SeverityLevel, string> = {
  [SeverityLevel.High]: 'text-[#DC2626] font-semibold',
  [SeverityLevel.Medium]: 'text-[#D97706] font-semibold',
  [SeverityLevel.Low]: 'text-[#2563EB] font-semibold',
};

/**
 * Renders the detection rules matrix, 12 ground-truth flags table, and structured JSON schemas.
 *
 * @param props - Handler to jump directly to `rules.py` or `anomaly.py` in the tree explorer.
 * @returns Detection catalog documentation screen.
 */
export function DetectionCatalogView({ onJumpToFile }: DetectionCatalogViewProps) {
  const [severityFilter, setSeverityFilter] = useState<SeverityLevel | 'all'>('all');
  const [methodFilter, setMethodFilter] = useState<
    'all' | 'Deterministic Rule' | 'Statistical / Cross-Signal'
  >('all');
  const [copiedSchema, setCopiedSchema] = useState<string | null>(null);

  const filteredRules = useMemo(() => {
    return DETECTION_RULES.filter((rule) => {
      const okSev = severityFilter === 'all' || rule.severity === severityFilter;
      const okMethod = methodFilter === 'all' || rule.method === methodFilter;
      return okSev && okMethod;
    });
  }, [severityFilter, methodFilter]);

  const filteredGroundTruth = useMemo(() => {
    return GROUND_TRUTH_FLAGS.filter(
      (flag) => severityFilter === 'all' || flag.severity === severityFilter,
    );
  }, [severityFilter]);

  /**
   * Copies a JSON schema contract to clipboard with brief confirmation state.
   *
   * @param schemaText - JSON schema string to copy.
   * @param schemaKey - Identifier of the schema card.
   */
  const handleCopySchema = async (schemaText: string, schemaKey: string) => {
    logFunctionCall('DetectionCatalogView.handleCopySchema', { schemaKey });
    const ok = await copyTextToClipboard(schemaText, schemaKey);
    if (ok) {
      setCopiedSchema(schemaKey);
      window.setTimeout(() => setCopiedSchema(null), 1800);
    }
  };

  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
          Detection Rules, Anomalies & Ground-Truth Manifest
        </h1>
        <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
          Complete Sprint 2 specification mapping 8 deterministic clinical integrity rules in{' '}
          <span className="font-mono text-slate-800">rules.py</span> and 3 statistical /
          cross-signal detectors in{' '}
          <span className="font-mono text-slate-800">anomaly.py</span> against the 12 planted
          ground-truth anomalies in{' '}
          <span className="font-mono text-slate-800">data/sample/ground_truth.csv</span>.
        </p>
      </section>

      <section
        aria-label="Ground truth summary counts"
        className="grid grid-cols-2 lg:grid-cols-4 gap-4"
      >
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">Total Planted Flags</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#0F172A] mt-1">
            {APP_CONFIG.syntheticDataset.totalGroundTruthFlags}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            60 subjects · 1,800 labs · 9 AEs
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">High Priority</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#DC2626] mt-1">
            {APP_CONFIG.syntheticDataset.severityBreakdown.high}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            PT-1004 · PT-1011 · PT-1029 · PT-1048
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">Medium Priority</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#D97706] mt-1">
            {APP_CONFIG.syntheticDataset.severityBreakdown.medium}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Unit mismatches, AE dates & AST trend
          </div>
        </div>
        <div className="bg-white border border-slate-200 rounded-lg p-5">
          <div className="text-xs text-slate-500">Low Priority</div>
          <div className="text-2xl font-bold font-mono tabular-nums text-[#2563EB] mt-1">
            {APP_CONFIG.syntheticDataset.severityBreakdown.low}
          </div>
          <div className="text-xs text-slate-500 mt-1">
            Missing value, duplicate & missing visit
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-5 border-b border-slate-200 flex flex-wrap items-center justify-between gap-4">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Detector Engine Matrix ({filteredRules.length} of {DETECTION_RULES.length})
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Filter by clinical severity or detection methodology.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div
              role="group"
              aria-label="Filter by severity"
              className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md"
            >
              {(['all', SeverityLevel.High, SeverityLevel.Medium, SeverityLevel.Low] as const).map(
                (sev) => (
                  <button
                    key={sev}
                    type="button"
                    onClick={() => {
                      logFunctionCall('DetectionCatalogView.setSeverityFilter', { sev });
                      setSeverityFilter(sev);
                    }}
                    className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                      severityFilter === sev
                        ? 'bg-white text-[#0F172A] shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {sev === 'all' ? 'All Severities' : sev}
                  </button>
                ),
              )}
            </div>

            <div
              role="group"
              aria-label="Filter by detection method"
              className="inline-flex items-center gap-0.5 p-0.5 bg-slate-100 rounded-md"
            >
              {(
                ['all', 'Deterministic Rule', 'Statistical / Cross-Signal'] as const
              ).map((method) => (
                <button
                  key={method}
                  type="button"
                  onClick={() => {
                    logFunctionCall('DetectionCatalogView.setMethodFilter', { method });
                    setMethodFilter(method);
                  }}
                  className={`px-3 py-1 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
                    methodFilter === method
                      ? 'bg-white text-[#0F172A] shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {method === 'all' ? 'All Methods' : method}
                </button>
              ))}
            </div>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-5">Rule / Detector ID</th>
                <th className="py-2.5 px-4">Severity</th>
                <th className="py-2.5 px-4">Method · Category</th>
                <th className="py-2.5 px-4">Detection Logic</th>
                <th className="py-2.5 px-5">Source Module</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredRules.map((rule) => (
                <tr key={rule.ruleId} className="hover:bg-slate-50/70 align-top">
                  <td className="py-3 px-5 font-mono text-xs font-medium text-[#0F172A] whitespace-nowrap">
                    {rule.ruleId}
                  </td>
                  <td className={`py-3 px-4 text-xs whitespace-nowrap ${SEVERITY_TEXT_CLASS[rule.severity]}`}>
                    {rule.severity}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-600 whitespace-nowrap">
                    {rule.method} · {rule.category}
                  </td>
                  <td className="py-3 px-4 text-xs text-slate-700 leading-relaxed min-w-[260px]">
                    {rule.logic}
                  </td>
                  <td className="py-3 px-5 whitespace-nowrap">
                    <button
                      type="button"
                      onClick={() => {
                        logFunctionCall('DetectionCatalogView.jumpRuleFile', {
                          file: rule.sourceFile,
                        });
                        onJumpToFile(rule.sourceFile);
                      }}
                      className="inline-flex items-center gap-1 font-mono text-xs text-[#0D9488] hover:underline cursor-pointer"
                    >
                      <span>{rule.sourceFile.split('/').pop()}</span>
                      <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-5 border-b border-slate-200">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Planted Ground-Truth Manifest ({filteredGroundTruth.length} Flags)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            Asserted in <span className="font-mono text-slate-700">backend/tests/test_detection.py</span> against{' '}
            <span className="font-mono text-slate-700">data/sample/ground_truth.csv</span>.
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-5 text-right w-12">#</th>
                <th className="py-2.5 px-4">Subject ID</th>
                <th className="py-2.5 px-4">Severity</th>
                <th className="py-2.5 px-4">Rule ID</th>
                <th className="py-2.5 px-5">Planted Clinical Evidence</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {filteredGroundTruth.map((flag) => (
                <tr key={`${flag.subjectId}-${flag.ruleId}`} className="hover:bg-slate-50/70">
                  <td className="py-2.5 px-5 text-right font-mono tabular-nums text-xs text-slate-400">
                    {String(flag.flagNumber).padStart(2, '0')}
                  </td>
                  <td className="py-2.5 px-4 font-mono tabular-nums text-xs font-semibold text-[#0F172A] whitespace-nowrap">
                    {flag.subjectId}
                  </td>
                  <td className={`py-2.5 px-4 text-xs whitespace-nowrap ${SEVERITY_TEXT_CLASS[flag.severity]}`}>
                    {flag.severity}
                  </td>
                  <td className="py-2.5 px-4 font-mono text-xs text-slate-700 whitespace-nowrap">
                    {flag.ruleId}
                  </td>
                  <td className="py-2.5 px-5 text-xs text-slate-600">
                    {flag.evidenceSummary}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                FindingRecord Output Contract
              </h3>
              <p className="text-xs text-slate-500">
                Emitted by rules.py & anomaly.py into cliniq.findings
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopySchema(FINDING_RECORD_SCHEMA, 'finding')}
              className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {copiedSchema === 'finding' ? (
                <Check className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedSchema === 'finding' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="p-4 bg-[#0F172A] text-slate-100 text-xs font-mono leading-relaxed rounded-md overflow-x-auto">
            <code>{FINDING_RECORD_SCHEMA}</code>
          </pre>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-semibold text-[#0F172A]">
                Gemini 4 Explanation response_schema
              </h3>
              <p className="text-xs text-slate-500">
                Enforced & citation-validated in backend/app/services/explain.py
              </p>
            </div>
            <button
              type="button"
              onClick={() => handleCopySchema(GEMINI_EXPLANATION_SCHEMA, 'explain')}
              className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-slate-900 cursor-pointer"
            >
              {copiedSchema === 'explain' ? (
                <Check className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
              ) : (
                <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              )}
              <span>{copiedSchema === 'explain' ? 'Copied' : 'Copy'}</span>
            </button>
          </div>
          <pre className="p-4 bg-[#0F172A] text-slate-100 text-xs font-mono leading-relaxed rounded-md overflow-x-auto">
            <code>{GEMINI_EXPLANATION_SCHEMA}</code>
          </pre>
        </div>
      </section>
    </div>
  );
}

/**
 * Screen 4 — Sortable & Filterable Clinical Findings Queue.
 *
 * Feature Overview:
 * Displays all deterministic rule violations, statistical outliers, and cross-signal
 * anomalies for the active ClinIQ AI run in a high-density, keyboard-accessible triage
 * table. Reviewers can filter by Severity (`All`, `High`, `Medium`, `Low`), Quality
 * Category, and Human Review Status (`All`, `Open`, `Confirmed`, `Dismissed`,
 * `Needs follow-up`), search across Subject IDs, Rule IDs, and evidence strings, and
 * sort by Severity, Subject ID, Category, or Decision Urgency Score. Clicking any row
 * opens the Finding Detail Drawer (Screen 5).
 *
 * Use Cases:
 * 1. Triage Queue Processing: Filtering down to Open High-priority findings and
 *    stepping through them sequentially to record clinical QA decisions.
 * 2. Targeted Subject Lookup: Searching `PT-1048` or `RULE_UNIT_MISMATCH` to verify
 *    evidence rows, plain-English explanations, and suggested next checks.
 */

import { ArrowUpDown, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  type AnalysisRun,
  ClinicalSeverity,
  type EnrichedFinding,
} from '../../server/types/clinicalTypes';
import { logFunctionCall } from '../utils/logger';

interface FindingsTablePageProps {
  run: AnalysisRun;
  initialSeverity?: ClinicalSeverity | 'ALL';
  initialCategory?: string;
  onSelectFinding: (findingId: string) => void;
}

type SortField = 'severity' | 'subject_id' | 'category' | 'urgency';
type StatusFilter = 'ALL' | EnrichedFinding['status'];

const SEVERITY_RANK: Record<ClinicalSeverity, number> = {
  [ClinicalSeverity.High]: 3,
  [ClinicalSeverity.Medium]: 2,
  [ClinicalSeverity.Low]: 1,
};

/**
 * Maps finding severity to explicit clinical text styling (zero pill enclosures).
 *
 * @param severity - Finding severity enum value.
 * @returns Tailwind color class string.
 */
function severityTextClass(severity: ClinicalSeverity): string {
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
 * Formats review status enum into readable triage label and color.
 *
 * @param status - Finding review status.
 * @returns Object containing label and Tailwind text class.
 */
function formatStatusDisplay(status: EnrichedFinding['status']): {
  label: string;
  className: string;
} {
  switch (status) {
    case 'confirmed':
      return { label: 'Confirmed', className: 'text-[#0D9488] font-medium' };
    case 'dismissed':
      return { label: 'Dismissed', className: 'text-slate-500 font-medium' };
    case 'needs_follow_up':
      return { label: 'Needs follow-up', className: 'text-[#D97706] font-medium' };
    default:
      return { label: 'Open', className: 'text-slate-600' };
  }
}

/**
 * Renders the sortable, filterable Findings Queue table (Screen 4).
 *
 * @param props - Active run, optional preset filters, and row selection callback.
 * @returns Findings Queue screen layout.
 */
export function FindingsTablePage({
  run,
  initialSeverity = 'ALL',
  initialCategory = 'ALL',
  onSelectFinding,
}: FindingsTablePageProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [severityFilter, setSeverityFilter] = useState<ClinicalSeverity | 'ALL'>(
    initialSeverity,
  );
  const [categoryFilter, setCategoryFilter] = useState<string>(initialCategory);
  const [statusFilter, setStatusFilter] = useState<StatusFilter>('ALL');
  const [sortField, setSortField] = useState<SortField>('severity');
  const [sortDir, setSortDir] = useState<'asc' | 'desc'>('desc');

  const categoryOptions = useMemo(
    () => Array.from(new Set(run.findings.map((f) => f.category))).sort(),
    [run.findings],
  );

  /**
   * Toggles sorting on a column header.
   *
   * @param field - Target sort field.
   */
  const handleToggleSort = (field: SortField) => {
    logFunctionCall('FindingsTablePage.handleToggleSort', { field });
    if (sortField === field) {
      setSortDir((prev) => (prev === 'desc' ? 'asc' : 'desc'));
    } else {
      setSortField(field);
      setSortDir(field === 'subject_id' || field === 'category' ? 'asc' : 'desc');
    }
  };

  /**
   * Clears all active table filters back to defaults.
   */
  const handleResetFilters = () => {
    logFunctionCall('FindingsTablePage.handleResetFilters', {});
    setSearchQuery('');
    setSeverityFilter('ALL');
    setCategoryFilter('ALL');
    setStatusFilter('ALL');
  };

  const filteredFindings = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const list = run.findings.filter((f) => {
      if (severityFilter !== 'ALL' && f.severity !== severityFilter) {
        return false;
      }
      if (categoryFilter !== 'ALL' && f.category !== categoryFilter) {
        return false;
      }
      if (statusFilter !== 'ALL' && f.status !== statusFilter) {
        return false;
      }
      if (q) {
        const haystack = [
          f.subject_id,
          f.rule_id,
          f.category,
          f.evidence_summary,
          f.explanation?.explanation.plain_english_summary ?? '',
        ]
          .join(' ')
          .toLowerCase();
        if (!haystack.includes(q)) {
          return false;
        }
      }
      return true;
    });

    const mult = sortDir === 'asc' ? 1 : -1;
    return [...list].sort((a, b) => {
      switch (sortField) {
        case 'severity': {
          const diff = SEVERITY_RANK[a.severity] - SEVERITY_RANK[b.severity];
          return diff !== 0 ? diff * mult : a.subject_id.localeCompare(b.subject_id);
        }
        case 'subject_id':
          return a.subject_id.localeCompare(b.subject_id) * mult;
        case 'category':
          return a.category.localeCompare(b.category) * mult;
        case 'urgency': {
          const ua = a.explanation?.gating?.urgency_score ?? a.score * 5;
          const ub = b.explanation?.gating?.urgency_score ?? b.score * 5;
          return (ua - ub) * mult;
        }
        default:
          return 0;
      }
    });
  }, [
    run.findings,
    searchQuery,
    severityFilter,
    categoryFilter,
    statusFilter,
    sortField,
    sortDir,
  ]);

  const hasActiveFilters =
    searchQuery.trim() !== '' ||
    severityFilter !== 'ALL' ||
    categoryFilter !== 'ALL' ||
    statusFilter !== 'ALL';

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-3">
        <div className="space-y-1">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Findings Queue
          </h1>
          <p className="text-xs text-slate-500 font-mono tabular-nums">
            Showing {filteredFindings.length} of {run.findings.length} findings ·{' '}
            {run.kpis.reviewed_count} reviewed
          </p>
        </div>

        {hasActiveFilters && (
          <button
            type="button"
            onClick={handleResetFilters}
            className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-[#0F172A] underline cursor-pointer self-start sm:self-auto"
          >
            <X className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset filters</span>
          </button>
        )}
      </div>

      {/* Filter Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center gap-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search
            className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Subject ID (e.g. PT-1048), rule, or evidence..."
            aria-label="Search findings"
            className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-900 placeholder:text-slate-400 focus:outline-none focus:border-[#0D9488]"
          />
        </div>

        {/* Severity Segmented Filter */}
        <div
          role="group"
          aria-label="Filter by severity"
          className="inline-flex border border-slate-300 rounded-md overflow-hidden text-xs shrink-0"
        >
          {(['ALL', ClinicalSeverity.High, ClinicalSeverity.Medium, ClinicalSeverity.Low] as const).map(
            (sev) => {
              const active = severityFilter === sev;
              return (
                <button
                  key={sev}
                  type="button"
                  onClick={() => {
                    logFunctionCall('FindingsTablePage.setSeverityFilter', { sev });
                    setSeverityFilter(sev);
                  }}
                  className={`px-3 py-2 font-medium transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F172A] text-white'
                      : 'bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  {sev === 'ALL' ? 'All' : sev}
                </button>
              );
            },
          )}
        </div>

        <select
          aria-label="Filter by quality category"
          value={categoryFilter}
          onChange={(e) => setCategoryFilter(e.target.value)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:border-[#0D9488]"
        >
          <option value="ALL">All categories</option>
          {categoryOptions.map((cat) => (
            <option key={cat} value={cat}>
              {cat}
            </option>
          ))}
        </select>

        <select
          aria-label="Filter by review status"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value as StatusFilter)}
          className="px-3 py-2 text-xs bg-white border border-slate-300 rounded-md text-slate-700 focus:outline-none focus:border-[#0D9488]"
        >
          <option value="ALL">All statuses</option>
          <option value="open">Open</option>
          <option value="confirmed">Confirmed</option>
          <option value="dismissed">Dismissed</option>
          <option value="needs_follow_up">Needs follow-up</option>
        </select>
      </div>

      {/* Findings Table */}
      <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('severity')}
                    className="inline-flex items-center gap-1 hover:text-[#0F172A] cursor-pointer"
                  >
                    <span>Severity</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('subject_id')}
                    className="inline-flex items-center gap-1 hover:text-[#0F172A] cursor-pointer"
                  >
                    <span>Subject</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-3 px-4">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('category')}
                    className="inline-flex items-center gap-1 hover:text-[#0F172A] cursor-pointer"
                  >
                    <span>Category & Rule</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-3 px-4">Explanation & Next Check</th>
                <th className="py-3 px-4 text-right">
                  <button
                    type="button"
                    onClick={() => handleToggleSort('urgency')}
                    className="inline-flex items-center gap-1 hover:text-[#0F172A] cursor-pointer"
                  >
                    <span>Urgency</span>
                    <ArrowUpDown className="w-3 h-3" aria-hidden="true" />
                  </button>
                </th>
                <th className="py-3 px-4 text-right">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200 text-xs">
              {filteredFindings.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 px-4 text-center text-slate-500">
                    No findings match the current filter criteria.
                  </td>
                </tr>
              ) : (
                filteredFindings.map((finding) => {
                  const statusMeta = formatStatusDisplay(finding.status);
                  const urgency = finding.explanation?.gating?.urgency_score;
                  const summaryText =
                    finding.explanation?.explanation.plain_english_summary ??
                    finding.evidence_summary;
                  const nextCheck =
                    finding.explanation?.explanation.suggested_next_checks?.[0];

                  return (
                    <tr
                      key={finding.finding_id}
                      onClick={() => {
                        logFunctionCall('FindingsTablePage.selectRow', {
                          findingId: finding.finding_id,
                          subjectId: finding.subject_id,
                        });
                        onSelectFinding(finding.finding_id);
                      }}
                      className="hover:bg-slate-50/90 transition-colors cursor-pointer align-top"
                    >
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span className={severityTextClass(finding.severity)}>
                          {finding.severity}
                        </span>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap font-mono font-semibold text-[#0F172A]">
                        {finding.subject_id}
                      </td>
                      <td className="py-3.5 px-4 min-w-[180px]">
                        <div className="font-medium text-slate-900">
                          {finding.category}
                        </div>
                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">
                          {finding.rule_id}
                        </div>
                      </td>
                      <td className="py-3.5 px-4 max-w-md space-y-1">
                        <div className="text-slate-800 leading-relaxed">
                          {summaryText}
                        </div>
                        {nextCheck && (
                          <div className="text-[11px] text-slate-500">
                            <span className="font-medium text-slate-600">Next check:</span>{' '}
                            {nextCheck}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-right font-mono tabular-nums whitespace-nowrap text-slate-700">
                        {typeof urgency === 'number'
                          ? `${urgency.toFixed(1)} / 5`
                          : `${(finding.score * 5).toFixed(1)} / 5`}
                      </td>
                      <td className="py-3.5 px-4 text-right whitespace-nowrap">
                        <span className={statusMeta.className}>
                          {statusMeta.label}
                        </span>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

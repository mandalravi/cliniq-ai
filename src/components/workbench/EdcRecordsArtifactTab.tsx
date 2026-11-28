/**
 * EDC Subject & Clinical Domain Records Explorer, Interactive Data Queries & Subject Casebook.
 *
 * Feature Overview:
 * Renders Artifact 3 of the ClinIQ AI Trial Data Workbench:
 *   - **Clinical Domain Sub-Tabs**: Browse generated records across `DM` (Demographics),
 *     `VS` (Vital Signs), `AE` (Adverse Events), `EX` (Exposure), `LB` (Laboratory Results),
 *     and `Data Queries` with live search filtering by Subject ID, Site ID, or clinical term.
 *   - **Interactive Data Query Management**: Reviewers can filter queries by status
 *     (`All`, `Open`, `Answered`, `Closed`), enter a Site Coordinator response, and transition
 *     query status to `Answered` or `Closed` in real time.
 *   - **Consolidated Subject Casebook Drawer**: Clicking any Subject ID opens a clean
 *     slide-over casebook displaying that subject's unified DM header, EX dosing summary,
 *     VS longitudinal table, LB results, AE log, and linked Data Queries.
 *
 * Use Cases:
 * 1. EDC Data Listing Verification: Inspecting cross-linked synthetic subject records
 *    across all five CDASH domains before exporting or running Gemini analysis.
 * 2. Site Query Resolution Drill: Practicing clinical data management query answering
 *    and closure workflows directly within the workbench.
 */

import { CheckCircle2, FolderOpen, MessageSquare, Search, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  EdcDataQuery,
  EdcDomainCode,
  QueryStatus,
  WorkbenchDatasetBundle,
} from '../../types/workbenchTypes';
import { logFunctionCall } from '../../utils/logger';

type EdcSubTab = EdcDomainCode | 'QUERIES';

interface EdcRecordsArtifactTabProps {
  bundle: WorkbenchDatasetBundle;
  queries: EdcDataQuery[];
  reviewerEmail: string;
  onUpdateQuery: (
    queryId: string,
    updates: { status: QueryStatus; siteResponse: string; resolvedBy: string },
  ) => void;
}

/**
 * Renders the EDC clinical domain tables, interactive query queue, and slide-over Subject Casebook.
 *
 * @param props - Active dataset bundle, mutable queries list, reviewer email, and query update handler.
 * @returns EDC records & query management workspace.
 */
export function EdcRecordsArtifactTab({
  bundle,
  queries,
  reviewerEmail,
  onUpdateQuery,
}: EdcRecordsArtifactTabProps) {
  const [subTab, setSubTab] = useState<EdcSubTab>('DM');
  const [searchTerm, setSearchTerm] = useState('');
  const [queryStatusFilter, setQueryStatusFilter] = useState<QueryStatus | 'ALL'>('ALL');
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [draftResponses, setDraftResponses] = useState<Record<string, string>>({});

  const normalizedSearch = searchTerm.trim().toLowerCase();

  const openQueryCount = useMemo(
    () => queries.filter((q) => q.status === 'Open').length,
    [queries],
  );

  const filteredDm = useMemo(
    () =>
      bundle.dm.filter(
        (r) =>
          !normalizedSearch ||
          r.SUBJID.toLowerCase().includes(normalizedSearch) ||
          r.SITEID.toLowerCase().includes(normalizedSearch) ||
          r.ARM.toLowerCase().includes(normalizedSearch),
      ),
    [bundle.dm, normalizedSearch],
  );

  const filteredVs = useMemo(
    () =>
      bundle.vs.filter(
        (r) =>
          !normalizedSearch ||
          r.SUBJID.toLowerCase().includes(normalizedSearch) ||
          r.SITEID.toLowerCase().includes(normalizedSearch) ||
          r.VISIT.toLowerCase().includes(normalizedSearch),
      ),
    [bundle.vs, normalizedSearch],
  );

  const filteredAe = useMemo(
    () =>
      bundle.ae.filter(
        (r) =>
          !normalizedSearch ||
          r.SUBJID.toLowerCase().includes(normalizedSearch) ||
          r.AETERM.toLowerCase().includes(normalizedSearch) ||
          r.SITEID.toLowerCase().includes(normalizedSearch),
      ),
    [bundle.ae, normalizedSearch],
  );

  const filteredEx = useMemo(
    () =>
      bundle.ex.filter(
        (r) =>
          !normalizedSearch ||
          r.SUBJID.toLowerCase().includes(normalizedSearch) ||
          r.EXTRT.toLowerCase().includes(normalizedSearch) ||
          r.SITEID.toLowerCase().includes(normalizedSearch),
      ),
    [bundle.ex, normalizedSearch],
  );

  const filteredLb = useMemo(
    () =>
      bundle.lb.filter(
        (r) =>
          !normalizedSearch ||
          r.SUBJID.toLowerCase().includes(normalizedSearch) ||
          r.LBTESTCD.toLowerCase().includes(normalizedSearch) ||
          r.LBTEST.toLowerCase().includes(normalizedSearch) ||
          r.SPECIMEN_ID.toLowerCase().includes(normalizedSearch),
      ),
    [bundle.lb, normalizedSearch],
  );

  const filteredQueries = useMemo(
    () =>
      queries.filter((q) => {
        if (queryStatusFilter !== 'ALL' && q.status !== queryStatusFilter) {
          return false;
        }
        if (!normalizedSearch) return true;
        return (
          q.subjectId.toLowerCase().includes(normalizedSearch) ||
          q.queryId.toLowerCase().includes(normalizedSearch) ||
          q.field.toLowerCase().includes(normalizedSearch) ||
          q.message.toLowerCase().includes(normalizedSearch)
        );
      }),
    [queries, queryStatusFilter, normalizedSearch],
  );

  // Subject Casebook slice
  const casebook = useMemo(() => {
    if (!selectedSubjectId) return null;
    const dmRec = bundle.dm.find((d) => d.SUBJID === selectedSubjectId) ?? null;
    if (!dmRec) return null;
    return {
      dm: dmRec,
      vs: bundle.vs.filter((r) => r.SUBJID === selectedSubjectId),
      ae: bundle.ae.filter((r) => r.SUBJID === selectedSubjectId),
      ex: bundle.ex.filter((r) => r.SUBJID === selectedSubjectId),
      lb: bundle.lb.filter((r) => r.SUBJID === selectedSubjectId),
      queries: queries.filter((q) => q.subjectId === selectedSubjectId),
    };
  }, [selectedSubjectId, bundle, queries]);

  /**
   * Opens the slide-over Subject Casebook drawer for a specific Subject ID.
   *
   * @param subjectId - Target subject identifier (e.g., `PT-2001`).
   */
  const handleOpenCasebook = (subjectId: string) => {
    logFunctionCall('EdcRecordsArtifactTab.handleOpenCasebook', { subjectId });
    setSelectedSubjectId(subjectId);
  };

  /**
   * Transitions a query to Answered or Closed while capturing site coordinator response text.
   *
   * @param q - Target `EdcDataQuery`.
   * @param nextStatus - Desired `QueryStatus`.
   */
  const handleQueryAction = (q: EdcDataQuery, nextStatus: QueryStatus) => {
    logFunctionCall('EdcRecordsArtifactTab.handleQueryAction', {
      queryId: q.queryId,
      nextStatus,
    });
    const responseText =
      (draftResponses[q.queryId] ?? q.siteResponse).trim() ||
      (nextStatus === 'Answered'
        ? 'Source document verified by site coordinator.'
        : 'Verified and closed by clinical data manager.');
    onUpdateQuery(q.queryId, {
      status: nextStatus,
      siteResponse: responseText,
      resolvedBy: nextStatus === 'Closed' ? reviewerEmail : q.resolvedBy,
    });
  };

  const tabs: Array<{ id: EdcSubTab; label: string; count: number }> = [
    { id: 'DM', label: 'DM · Demographics', count: bundle.dm.length },
    { id: 'VS', label: 'VS · Vitals', count: bundle.vs.length },
    { id: 'AE', label: 'AE · Adverse Events', count: bundle.ae.length },
    { id: 'EX', label: 'EX · Exposure', count: bundle.ex.length },
    { id: 'LB', label: 'LB · Labs', count: bundle.lb.length },
    { id: 'QUERIES', label: 'Data Queries', count: queries.length },
  ];

  return (
    <div className="space-y-5">
      {/* Domain Tabs & Search Bar */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="flex flex-wrap items-center gap-2">
          {tabs.map((t) => {
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => {
                  logFunctionCall('EdcRecordsArtifactTab.selectSubTab', {
                    subTab: t.id,
                  });
                  setSubTab(t.id);
                }}
                className={`px-3 py-1.5 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span>{t.label}</span>
                <span
                  className={`ml-1.5 font-mono text-[11px] tabular-nums ${
                    active
                      ? 'text-teal-200'
                      : t.id === 'QUERIES' && openQueryCount > 0
                        ? 'text-[#D97706] font-semibold'
                        : 'text-slate-400'
                  }`}
                >
                  {t.count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="relative flex-1 max-w-md">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Filter by Subject ID (PT-2001), Site, Test, or Term..."
              className="w-full pl-9 pr-3 py-2 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
            />
          </div>

          {subTab === 'QUERIES' ? (
            <div className="flex items-center gap-2 text-xs">
              {(['ALL', 'Open', 'Answered', 'Closed'] as const).map((status) => (
                <button
                  key={status}
                  type="button"
                  onClick={() => setQueryStatusFilter(status)}
                  className={`px-2.5 py-1.5 rounded-md border text-xs font-medium cursor-pointer ${
                    queryStatusFilter === status
                      ? 'bg-[#0D9488] text-white border-[#0D9488]'
                      : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                  }`}
                >
                  {status === 'ALL' ? 'All Queries' : status}
                </button>
              ))}
            </div>
          ) : (
            <div className="text-xs text-slate-500">
              Click any <span className="font-mono text-[#0D9488]">Subject ID</span> to open the unified Subject Casebook.
            </div>
          )}
        </div>
      </div>

      {/* Domain Tables */}
      {subTab === 'DM' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-semibold">Subject ID</th>
                  <th className="py-3 px-3 font-semibold">Site</th>
                  <th className="py-3 px-3 font-semibold">Arm</th>
                  <th className="py-3 px-3 font-semibold">Consent Date</th>
                  <th className="py-3 px-3 font-semibold text-right">Age</th>
                  <th className="py-3 px-3 font-semibold">Sex</th>
                  <th className="py-3 px-3 font-semibold">Race</th>
                  <th className="py-3 px-3 font-semibold">Country</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredDm.map((row) => (
                  <tr key={row.SUBJID} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() => handleOpenCasebook(row.SUBJID)}
                        className="inline-flex items-center gap-1.5 font-mono font-semibold text-[#0D9488] hover:underline cursor-pointer"
                      >
                        <FolderOpen className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{row.SUBJID}</span>
                      </button>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{row.SITEID}</td>
                    <td className="py-2.5 px-3 text-[#0F172A]">{row.ARM}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{row.RFICDTC}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-[#0F172A]">
                      {row.AGE}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{row.SEX}</td>
                    <td className="py-2.5 px-3 text-slate-600">{row.RACE}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{row.COUNTRY}</td>
                    <td
                      className={`py-2.5 px-4 font-medium ${
                        row.STATUS === 'Discontinued'
                          ? 'text-[#DC2626]'
                          : row.STATUS === 'Completed'
                            ? 'text-[#0D9488]'
                            : 'text-[#2563EB]'
                      }`}
                    >
                      {row.STATUS}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'VS' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-semibold">Subject</th>
                  <th className="py-3 px-3 font-semibold">Site</th>
                  <th className="py-3 px-3 font-semibold">Visit</th>
                  <th className="py-3 px-3 font-semibold">Date</th>
                  <th className="py-3 px-3 font-semibold text-right">Sys / Dia (mmHg)</th>
                  <th className="py-3 px-3 font-semibold text-right">Pulse (bpm)</th>
                  <th className="py-3 px-3 font-semibold text-right">Temp (C)</th>
                  <th className="py-3 px-4 font-semibold text-right">Weight (kg)</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredVs.slice(0, 120).map((row, idx) => {
                  const bpInverted = row.SYSBP <= row.DIABP;
                  return (
                    <tr
                      key={`${row.SUBJID}-${row.VISITNUM}-${idx}`}
                      className={bpInverted ? 'bg-red-50/50' : 'hover:bg-slate-50/70'}
                    >
                      <td className="py-2.5 px-4">
                        <button
                          type="button"
                          onClick={() => handleOpenCasebook(row.SUBJID)}
                          className="font-mono font-semibold text-[#0D9488] hover:underline cursor-pointer"
                        >
                          {row.SUBJID}
                        </button>
                      </td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{row.SITEID}</td>
                      <td className="py-2.5 px-3 text-[#0F172A]">{row.VISIT}</td>
                      <td className="py-2.5 px-3 font-mono text-slate-600">{row.VSDTC}</td>
                      <td
                        className={`py-2.5 px-3 font-mono tabular-nums text-right ${
                          bpInverted
                            ? 'text-[#DC2626] font-bold'
                            : 'text-[#0F172A]'
                        }`}
                      >
                        {row.SYSBP} / {row.DIABP}
                        {bpInverted ? ' (!)' : ''}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-700">
                        {row.PULSE}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-700">
                        {row.TEMP_C.toFixed(1)}
                      </td>
                      <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-700">
                        {row.WEIGHT_KG.toFixed(1)}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {filteredVs.length > 120 && (
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] font-mono text-slate-500">
              Showing first 120 of {filteredVs.length} vital sign rows. Use search or Export Bundle for complete CSV.
            </div>
          )}
        </div>
      )}

      {subTab === 'AE' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-semibold">AE ID</th>
                  <th className="py-3 px-3 font-semibold">Subject</th>
                  <th className="py-3 px-3 font-semibold">Verbatim Term & SOC</th>
                  <th className="py-3 px-3 font-semibold">Start → End</th>
                  <th className="py-3 px-3 font-semibold">Severity</th>
                  <th className="py-3 px-3 font-semibold">Serious</th>
                  <th className="py-3 px-3 font-semibold">Causality</th>
                  <th className="py-3 px-4 font-semibold">Outcome</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredAe.map((row) => {
                  const dateInverted = Boolean(row.AEENDTC) && row.AEENDTC < row.AESTDTC;
                  return (
                    <tr
                      key={row.AEID}
                      className={dateInverted ? 'bg-red-50/50' : 'hover:bg-slate-50/70'}
                    >
                      <td className="py-2.5 px-4 font-mono text-slate-600">{row.AEID}</td>
                      <td className="py-2.5 px-3">
                        <button
                          type="button"
                          onClick={() => handleOpenCasebook(row.SUBJID)}
                          className="font-mono font-semibold text-[#0D9488] hover:underline cursor-pointer"
                        >
                          {row.SUBJID}
                        </button>
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="font-medium text-[#0F172A]">{row.AETERM}</div>
                        <div className="text-[11px] text-slate-500">{row.AEBODSYS}</div>
                      </td>
                      <td
                        className={`py-2.5 px-3 font-mono whitespace-nowrap ${
                          dateInverted ? 'text-[#DC2626] font-semibold' : 'text-slate-600'
                        }`}
                      >
                        {row.AESTDTC} → {row.AEENDTC}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-semibold ${
                          row.AESEV === 'Severe'
                            ? 'text-[#DC2626]'
                            : row.AESEV === 'Moderate'
                              ? 'text-[#D97706]'
                              : 'text-slate-600'
                        }`}
                      >
                        {row.AESEV}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-mono font-semibold ${
                          row.AESER === 'Y' ? 'text-[#DC2626]' : 'text-slate-400'
                        }`}
                      >
                        {row.AESER}
                      </td>
                      <td className="py-2.5 px-3 text-slate-700">{row.AEREL}</td>
                      <td className="py-2.5 px-4 text-slate-600">{row.AEOUT}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'EX' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-semibold">EX ID</th>
                  <th className="py-3 px-3 font-semibold">Subject</th>
                  <th className="py-3 px-3 font-semibold">Treatment</th>
                  <th className="py-3 px-3 font-semibold text-right">Dose</th>
                  <th className="py-3 px-3 font-semibold">Route</th>
                  <th className="py-3 px-3 font-semibold">Dosing Window</th>
                  <th className="py-3 px-4 font-semibold text-right">Adherence</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredEx.map((row) => (
                  <tr key={row.EXID} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-slate-600">{row.EXID}</td>
                    <td className="py-2.5 px-3">
                      <button
                        type="button"
                        onClick={() => handleOpenCasebook(row.SUBJID)}
                        className="font-mono font-semibold text-[#0D9488] hover:underline cursor-pointer"
                      >
                        {row.SUBJID}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-[#0F172A] font-medium">{row.EXTRT}</td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-700">
                      {row.EXDOSE} {row.EXDOSU}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{row.EXROUTE}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">
                      {row.EXSTDTC} → {row.EXENDTC}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-mono tabular-nums text-right font-semibold ${
                        row.ADHERENCE_PCT < 80 ? 'text-[#D97706]' : 'text-[#0D9488]'
                      }`}
                    >
                      {row.ADHERENCE_PCT.toFixed(1)}%
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'LB' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-semibold">Subject</th>
                  <th className="py-3 px-3 font-semibold">Visit</th>
                  <th className="py-3 px-3 font-semibold">Date</th>
                  <th className="py-3 px-3 font-semibold">Specimen ID</th>
                  <th className="py-3 px-3 font-semibold">Test</th>
                  <th className="py-3 px-3 font-semibold text-right">Result</th>
                  <th className="py-3 px-3 font-semibold text-right">Ref Range</th>
                  <th className="py-3 px-4 font-semibold">Flag</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredLb.slice(0, 140).map((row, idx) => (
                  <tr
                    key={`${row.SPECIMEN_ID}-${idx}`}
                    className={
                      row.LBNRIND === 'CRITICAL'
                        ? 'bg-red-50/40'
                        : 'hover:bg-slate-50/70'
                    }
                  >
                    <td className="py-2.5 px-4">
                      <button
                        type="button"
                        onClick={() => handleOpenCasebook(row.SUBJID)}
                        className="font-mono font-semibold text-[#0D9488] hover:underline cursor-pointer"
                      >
                        {row.SUBJID}
                      </button>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{row.VISIT}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">{row.LBDTC}</td>
                    <td className="py-2.5 px-3 font-mono text-[11px] text-slate-500">
                      {row.SPECIMEN_ID}
                    </td>
                    <td className="py-2.5 px-3 font-mono font-semibold text-[#0F172A]">
                      {row.LBTESTCD}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right font-semibold text-[#0F172A]">
                      {row.LBORRES} {row.LBORRESU}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-500">
                      {row.LBNRLO}–{row.LBNRHI}
                    </td>
                    <td
                      className={`py-2.5 px-4 font-mono font-semibold ${
                        row.LBNRIND === 'CRITICAL'
                          ? 'text-[#DC2626]'
                          : row.LBNRIND === 'HIGH' || row.LBNRIND === 'LOW'
                            ? 'text-[#D97706]'
                            : 'text-[#0D9488]'
                      }`}
                    >
                      {row.LBNRIND}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filteredLb.length > 140 && (
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] font-mono text-slate-500">
              Showing first 140 of {filteredLb.length} EDC laboratory records. Filter by Subject ID or download CSV in Export Bundle.
            </div>
          )}
        </div>
      )}

      {subTab === 'QUERIES' && (
        <div className="space-y-3">
          {filteredQueries.length === 0 ? (
            <div className="bg-white border border-slate-200 rounded-lg p-8 text-center text-xs text-slate-500">
              No EDC Data Queries match the current filter. Adjust Discrepancy Rate or raise a new query from Central Lab Reconciliation.
            </div>
          ) : (
            filteredQueries.map((q) => {
              const draft = draftResponses[q.queryId] ?? q.siteResponse;
              return (
                <div
                  key={q.queryId}
                  className="bg-white border border-slate-200 rounded-lg p-5 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono font-bold text-[#0F172A]">
                        {q.queryId}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <button
                        type="button"
                        onClick={() => handleOpenCasebook(q.subjectId)}
                        className="font-mono font-semibold text-[#0D9488] hover:underline cursor-pointer"
                      >
                        {q.subjectId}
                      </button>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-mono text-slate-600">
                        {q.domain} / {q.field}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="text-slate-500">{q.visit}</span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span className="font-mono text-[11px] text-slate-400">
                        {q.ruleRef}
                      </span>
                    </div>

                    <div className="flex items-center gap-3">
                      <span
                        className={`font-semibold ${
                          q.severity === 'High'
                            ? 'text-[#DC2626]'
                            : q.severity === 'Medium'
                              ? 'text-[#D97706]'
                              : 'text-[#2563EB]'
                        }`}
                      >
                        {q.severity}
                      </span>
                      <span className="text-slate-300" aria-hidden="true">·</span>
                      <span
                        className={`font-mono font-semibold ${
                          q.status === 'Open'
                            ? 'text-[#DC2626]'
                            : q.status === 'Answered'
                              ? 'text-[#D97706]'
                              : 'text-[#0D9488]'
                        }`}
                      >
                        {q.status}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-slate-700 leading-relaxed">
                    {q.message}
                  </p>

                  <div className="flex flex-col sm:flex-row sm:items-center gap-2.5 pt-2 border-t border-slate-100">
                    <input
                      type="text"
                      value={draft}
                      onChange={(e) =>
                        setDraftResponses((prev) => ({
                          ...prev,
                          [q.queryId]: e.target.value,
                        }))
                      }
                      disabled={q.status === 'Closed'}
                      placeholder="Enter site coordinator response or reconciliation note..."
                      className="flex-1 px-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488] disabled:bg-slate-50 disabled:text-slate-500"
                    />
                    <div className="flex items-center gap-2 shrink-0">
                      {q.status !== 'Closed' && (
                        <>
                          <button
                            type="button"
                            onClick={() => handleQueryAction(q, 'Answered')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0F172A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                          >
                            <MessageSquare className="w-3.5 h-3.5 text-[#D97706]" aria-hidden="true" />
                            <span>Mark Answered</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleQueryAction(q, 'Closed')}
                            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 rounded-md cursor-pointer"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>Close Query</span>
                          </button>
                        </>
                      )}
                      {q.status === 'Closed' && (
                        <span className="text-[11px] font-mono text-[#0D9488]">
                          Closed by {q.resolvedBy || reviewerEmail}
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>
      )}

      {/* Slide-Over Subject Casebook Drawer */}
      {casebook && (
        <div className="fixed inset-0 z-50 flex justify-end">
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setSelectedSubjectId(null)}
            aria-hidden="true"
          />
          <div
            role="dialog"
            aria-label={`Subject Casebook ${casebook.dm.SUBJID}`}
            className="relative z-10 w-full max-w-2xl bg-white h-full overflow-y-auto border-l border-slate-200 flex flex-col"
          >
            <div className="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex items-center justify-between">
              <div>
                <div className="text-xs font-mono text-[#0D9488] font-semibold">
                  SUBJECT CASEBOOK · {casebook.dm.USUBJID}
                </div>
                <h3 className="text-base font-bold text-[#0F172A] mt-0.5">
                  {casebook.dm.SUBJID} — {casebook.dm.ARM}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setSelectedSubjectId(null)}
                aria-label="Close Subject Casebook"
                className="inline-flex items-center justify-center w-9 h-9 text-slate-500 hover:text-slate-900 rounded-md cursor-pointer"
              >
                <X className="w-5 h-5" aria-hidden="true" />
              </button>
            </div>

            <div className="p-6 space-y-6 text-xs">
              {/* DM Header */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-4 p-4 bg-slate-50 border border-slate-200 rounded-md">
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Site</div>
                  <div className="font-mono font-semibold text-[#0F172A] mt-0.5">{casebook.dm.SITEID}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Age / Sex</div>
                  <div className="font-mono font-semibold text-[#0F172A] mt-0.5">
                    {casebook.dm.AGE}y · {casebook.dm.SEX}
                  </div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Consent Date</div>
                  <div className="font-mono font-semibold text-[#0F172A] mt-0.5">{casebook.dm.RFICDTC}</div>
                </div>
                <div>
                  <div className="text-[10px] uppercase tracking-wider text-slate-400">Status</div>
                  <div className="font-semibold text-[#0D9488] mt-0.5">{casebook.dm.STATUS}</div>
                </div>
              </div>

              {/* Exposure */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Exposure (EX)
                </h4>
                {casebook.ex.map((e) => (
                  <div
                    key={e.EXID}
                    className="p-3 border border-slate-200 rounded-md flex flex-wrap items-center justify-between gap-2"
                  >
                    <div>
                      <span className="font-mono font-semibold text-[#0F172A]">{e.EXTRT}</span>
                      <span className="text-slate-500 ml-2">
                        {e.EXDOSE} {e.EXDOSU} {e.EXROUTE}
                      </span>
                    </div>
                    <div className="font-mono text-slate-600">
                      {e.EXSTDTC} → {e.EXENDTC} · Adherence{' '}
                      <span className={e.ADHERENCE_PCT < 80 ? 'text-[#D97706] font-bold' : 'text-[#0D9488] font-bold'}>
                        {e.ADHERENCE_PCT}%
                      </span>
                    </div>
                  </div>
                ))}
              </div>

              {/* Queries */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Linked Data Queries ({casebook.queries.length})
                </h4>
                {casebook.queries.length === 0 ? (
                  <div className="text-slate-500">No open or historical queries for this subject.</div>
                ) : (
                  <div className="space-y-2">
                    {casebook.queries.map((q) => (
                      <div key={q.queryId} className="p-3 border border-slate-200 rounded-md space-y-1">
                        <div className="flex items-center justify-between">
                          <span className="font-mono font-semibold text-[#0F172A]">
                            {q.queryId} · {q.domain} ({q.field})
                          </span>
                          <span
                            className={`font-mono font-semibold ${
                              q.status === 'Closed' ? 'text-[#0D9488]' : 'text-[#DC2626]'
                            }`}
                          >
                            {q.status}
                          </span>
                        </div>
                        <div className="text-slate-700">{q.message}</div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Adverse Events */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Adverse Events ({casebook.ae.length})
                </h4>
                {casebook.ae.length === 0 ? (
                  <div className="text-slate-500">No adverse events logged.</div>
                ) : (
                  <div className="space-y-2">
                    {casebook.ae.map((a) => (
                      <div key={a.AEID} className="p-3 border border-slate-200 rounded-md flex items-center justify-between gap-2">
                        <div>
                          <div className="font-semibold text-[#0F172A]">{a.AETERM}</div>
                          <div className="font-mono text-[11px] text-slate-500">
                            {a.AESTDTC} → {a.AEENDTC} · {a.AEREL}
                          </div>
                        </div>
                        <div className="text-right font-mono">
                          <div className={a.AESEV === 'Severe' ? 'text-[#DC2626] font-bold' : 'text-slate-700'}>
                            {a.AESEV}
                          </div>
                          <div className="text-[11px] text-slate-500">SAE: {a.AESER}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Vitals */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  Vital Signs Trajectory ({casebook.vs.length} visits)
                </h4>
                <div className="border border-slate-200 rounded-md overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                        <th className="py-2 px-3">Visit</th>
                        <th className="py-2 px-2">Date</th>
                        <th className="py-2 px-2 text-right">BP</th>
                        <th className="py-2 px-2 text-right">Pulse</th>
                        <th className="py-2 px-3 text-right">Weight</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {casebook.vs.map((v) => (
                        <tr key={v.VISITNUM}>
                          <td className="py-2 px-3 font-medium text-[#0F172A]">{v.VISIT}</td>
                          <td className="py-2 px-2 font-mono text-slate-500">{v.VSDTC}</td>
                          <td className="py-2 px-2 font-mono tabular-nums text-right">
                            {v.SYSBP}/{v.DIABP}
                          </td>
                          <td className="py-2 px-2 font-mono tabular-nums text-right">{v.PULSE}</td>
                          <td className="py-2 px-3 font-mono tabular-nums text-right">{v.WEIGHT_KG} kg</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Labs */}
              <div>
                <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-400 mb-2">
                  EDC Laboratory Results ({casebook.lb.length} rows)
                </h4>
                <div className="border border-slate-200 rounded-md overflow-x-auto">
                  <table className="w-full text-left border-collapse text-xs">
                    <thead>
                      <tr className="bg-slate-50 border-b border-slate-200 text-[10px] uppercase text-slate-500">
                        <th className="py-2 px-3">Visit</th>
                        <th className="py-2 px-2">Test</th>
                        <th className="py-2 px-2 text-right">Result</th>
                        <th className="py-2 px-3">Flag</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {casebook.lb.map((l, idx) => (
                        <tr key={`${l.SPECIMEN_ID}-${idx}`}>
                          <td className="py-2 px-3 text-slate-700">{l.VISIT}</td>
                          <td className="py-2 px-2 font-mono font-semibold text-[#0F172A]">{l.LBTESTCD}</td>
                          <td className="py-2 px-2 font-mono tabular-nums text-right">
                            {l.LBORRES} {l.LBORRESU}
                          </td>
                          <td
                            className={`py-2 px-3 font-mono font-semibold ${
                              l.LBNRIND === 'CRITICAL'
                                ? 'text-[#DC2626]'
                                : l.LBNRIND === 'HIGH' || l.LBNRIND === 'LOW'
                                  ? 'text-[#D97706]'
                                  : 'text-[#0D9488]'
                            }`}
                          >
                            {l.LBNRIND}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

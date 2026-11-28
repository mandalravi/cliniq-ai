/**
 * External Central Lab Vendor Transfers & Side-by-Side EDC Reconciliation Workbench.
 *
 * Feature Overview:
 * Renders Artifact 4 of the ClinIQ AI Trial Data Workbench:
 *   - **Reconciliation KPI Strip**: Displays live counts for Total Comparisons, Exact
 *     Matches, Active Discrepancies, and Reconciled/Resolved rows.
 *   - **Side-by-Side EDC vs. External Central Lab Diff Table**: Compares EDC `LB` values,
 *     units, and collection dates directly alongside `GlobalCentral BioLabs Inc.` transfer
 *     records (`Value Mismatch`, `Unit Mismatch`, `Date Mismatch`, `Missing in EDC`,
 *     `Missing in Vendor`).
 *   - **Interactive Reconciliation Actions**: Lets reviewers filter by discrepancy type,
 *     click **"Raise EDC Query"** (creating a linked query inside Artifact 3 immediately),
 *     or toggle **"Mark Reconciled"**.
 *   - **Raw Central Lab Vendor Transfer Listing**: Allows inspecting the unedited vendor
 *     CSV payload (`TRANSFER_BATCH_ID`, `ACCESSION_ID`, `SPECIMEN_ID`, `LOINC`, `RESULT_VALUE`,
 *     `RESULT_UNIT`, `COLLECTION_DATE`).
 *
 * Use Cases:
 * 1. Vendor Data Reconciliation: Catching transcription errors, non-canonical units,
 *    shifted collection dates, and missing EDC/vendor specimens before database lock.
 * 2. Closed-Loop Query Creation: Raising traceable queries from lab diffs directly into
 *    the EDC Data Queries register.
 */

import { CheckCircle2, FileWarning, Search } from 'lucide-react';
import { useMemo, useState } from 'react';
import type {
  LabReconciliationRow,
  ReconciliationStatus,
  VendorLabTransferRecord,
} from '../../types/workbenchTypes';
import { logFunctionCall } from '../../utils/logger';

interface LabReconciliationArtifactTabProps {
  transferBatchId: string;
  vendorLabs: VendorLabTransferRecord[];
  reconciliation: LabReconciliationRow[];
  onToggleReconciled: (reconId: string) => void;
  onRaiseQueryFromRecon: (row: LabReconciliationRow) => void;
}

type ReconViewMode = 'reconciliation' | 'vendor_raw';

/**
 * Renders the Central Lab Vendor Transfer viewer and interactive side-by-side EDC Reconciliation table.
 *
 * @param props - Vendor batch ID, vendor rows, reconciliation rows, and interactive mutation handlers.
 * @returns Central Lab Reconciliation workspace.
 */
export function LabReconciliationArtifactTab({
  transferBatchId,
  vendorLabs,
  reconciliation,
  onToggleReconciled,
  onRaiseQueryFromRecon,
}: LabReconciliationArtifactTabProps) {
  const [viewMode, setViewMode] = useState<ReconViewMode>('reconciliation');
  const [statusFilter, setStatusFilter] = useState<
    'DISCREPANCIES' | 'ALL' | ReconciliationStatus
  >('DISCREPANCIES');
  const [searchTerm, setSearchTerm] = useState('');

  const normalizedSearch = searchTerm.trim().toLowerCase();

  const metrics = useMemo(() => {
    const total = reconciliation.length;
    const matched = reconciliation.filter((r) => r.status === 'Matched').length;
    const discrepancies = total - matched;
    const resolvedDiscrepancies = reconciliation.filter(
      (r) => r.status !== 'Matched' && r.reconciled,
    ).length;
    return { total, matched, discrepancies, resolvedDiscrepancies };
  }, [reconciliation]);

  const filteredRecon = useMemo(
    () =>
      reconciliation.filter((r) => {
        if (statusFilter === 'DISCREPANCIES' && r.status === 'Matched') {
          return false;
        }
        if (
          statusFilter !== 'DISCREPANCIES' &&
          statusFilter !== 'ALL' &&
          r.status !== statusFilter
        ) {
          return false;
        }
        if (!normalizedSearch) return true;
        return (
          r.subjectId.toLowerCase().includes(normalizedSearch) ||
          r.testCode.toLowerCase().includes(normalizedSearch) ||
          r.specimenId.toLowerCase().includes(normalizedSearch) ||
          r.status.toLowerCase().includes(normalizedSearch)
        );
      }),
    [reconciliation, statusFilter, normalizedSearch],
  );

  const filteredVendor = useMemo(
    () =>
      vendorLabs.filter((v) => {
        if (!normalizedSearch) return true;
        return (
          v.SUBJID.toLowerCase().includes(normalizedSearch) ||
          v.TESTCD.toLowerCase().includes(normalizedSearch) ||
          v.ACCESSION_ID.toLowerCase().includes(normalizedSearch) ||
          v.SPECIMEN_ID.toLowerCase().includes(normalizedSearch)
        );
      }),
    [vendorLabs, normalizedSearch],
  );

  const filterButtons: Array<{
    id: 'DISCREPANCIES' | 'ALL' | ReconciliationStatus;
    label: string;
  }> = [
    { id: 'DISCREPANCIES', label: 'Discrepancies Only' },
    { id: 'Value Mismatch', label: 'Value Mismatch' },
    { id: 'Unit Mismatch', label: 'Unit Mismatch' },
    { id: 'Date Mismatch', label: 'Date Mismatch' },
    { id: 'Missing in EDC', label: 'Missing in EDC' },
    { id: 'Missing in Vendor', label: 'Missing in Vendor' },
    { id: 'ALL', label: 'All Comparisons' },
  ];

  return (
    <div className="space-y-6">
      {/* 4-Column Reconciliation KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Total Comparisons
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#0F172A]">
            {metrics.total}
          </div>
          <div className="text-[11px] font-mono text-slate-500 mt-1 truncate">
            Batch {transferBatchId}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Exact Matches
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#0D9488]">
            {metrics.matched}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            {metrics.total > 0
              ? `${((metrics.matched / metrics.total) * 100).toFixed(1)}% concordance`
              : '—'}
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Discrepancies Detected
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#DC2626]">
            {metrics.discrepancies}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Value, unit, date & missing rows
          </div>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-4">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Discrepancies Reconciled
          </div>
          <div className="mt-1 text-2xl font-bold font-mono tabular-nums text-[#2563EB]">
            {metrics.resolvedDiscrepancies} / {metrics.discrepancies}
          </div>
          <div className="text-[11px] text-slate-500 mt-1">
            Interactive sign-off progress
          </div>
        </div>
      </div>

      {/* Mode Switcher & Filters */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => {
                logFunctionCall('LabReconciliationArtifactTab.setViewMode', {
                  mode: 'reconciliation',
                });
                setViewMode('reconciliation');
              }}
              className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                viewMode === 'reconciliation'
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Side-by-Side EDC Reconciliation ({reconciliation.length})
            </button>
            <button
              type="button"
              onClick={() => {
                logFunctionCall('LabReconciliationArtifactTab.setViewMode', {
                  mode: 'vendor_raw',
                });
                setViewMode('vendor_raw');
              }}
              className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                viewMode === 'vendor_raw'
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              Raw Central Lab Transfer ({vendorLabs.length})
            </button>
          </div>

          <div className="relative w-full sm:w-72">
            <Search
              className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2"
              aria-hidden="true"
            />
            <input
              type="text"
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search Subject, Test, Specimen, Accession..."
              className="w-full pl-9 pr-3 py-1.5 text-xs bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
            />
          </div>
        </div>

        {viewMode === 'reconciliation' && (
          <div className="flex flex-wrap items-center gap-2 pt-1">
            {filterButtons.map((btn) => (
              <button
                key={btn.id}
                type="button"
                onClick={() => setStatusFilter(btn.id)}
                className={`px-2.5 py-1 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  statusFilter === btn.id
                    ? 'bg-[#0D9488] text-white border-[#0D9488]'
                    : 'bg-white text-slate-600 border-slate-200 hover:bg-slate-50'
                }`}
              >
                {btn.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Side-by-Side EDC vs. Vendor Reconciliation Table */}
      {viewMode === 'reconciliation' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-semibold">Subject / Visit / Test</th>
                  <th className="py-3 px-3 font-semibold">EDC LB Entry</th>
                  <th className="py-3 px-3 font-semibold">Central Lab Vendor</th>
                  <th className="py-3 px-3 font-semibold">Reconciliation Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredRecon.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-8 text-center text-slate-500">
                      No reconciliation rows match the selected filter.
                    </td>
                  </tr>
                ) : (
                  filteredRecon.slice(0, 140).map((row) => {
                    const isDisc = row.status !== 'Matched';
                    return (
                      <tr
                        key={row.reconId}
                        className={
                          isDisc && !row.reconciled
                            ? 'bg-red-50/25 hover:bg-red-50/40'
                            : 'hover:bg-slate-50/70'
                        }
                      >
                        <td className="py-3 px-4">
                          <div className="font-mono font-semibold text-[#0F172A]">
                            {row.subjectId}{' '}
                            <span className="text-[#0D9488]">{row.testCode}</span>
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5">
                            {row.visit} · <span className="font-mono">{row.specimenId}</span>
                          </div>
                        </td>

                        <td className="py-3 px-3 font-mono">
                          {row.edcValue !== null ? (
                            <>
                              <div className="font-semibold text-[#0F172A]">
                                {row.edcValue}{' '}
                                <span
                                  className={
                                    row.status === 'Unit Mismatch'
                                      ? 'text-[#DC2626] underline'
                                      : 'text-slate-600'
                                  }
                                >
                                  {row.edcUnit}
                                </span>
                              </div>
                              <div
                                className={`text-[11px] ${
                                  row.status === 'Date Mismatch'
                                    ? 'text-[#DC2626] font-semibold'
                                    : 'text-slate-400'
                                }`}
                              >
                                {row.edcDate}
                              </div>
                            </>
                          ) : (
                            <span className="text-[#DC2626] font-semibold">
                              Missing in EDC
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 font-mono">
                          {row.vendorValue !== null ? (
                            <>
                              <div className="font-semibold text-[#0F172A]">
                                {row.vendorValue}{' '}
                                <span className="text-[#0D9488]">{row.vendorUnit}</span>
                              </div>
                              <div className="text-[11px] text-slate-400">
                                {row.vendorDate}
                              </div>
                            </>
                          ) : (
                            <span className="text-[#D97706] font-semibold">
                              Missing in Vendor
                            </span>
                          )}
                        </td>

                        <td className="py-3 px-3 max-w-xs">
                          <div
                            className={`font-semibold ${
                              row.status === 'Matched'
                                ? 'text-[#0D9488]'
                                : row.reconciled
                                  ? 'text-[#2563EB]'
                                  : row.status === 'Value Mismatch' ||
                                      row.status === 'Missing in EDC'
                                    ? 'text-[#DC2626]'
                                    : 'text-[#D97706]'
                            }`}
                          >
                            {row.status}
                            {isDisc && row.reconciled ? ' · Reconciled' : ''}
                          </div>
                          <div className="text-[11px] text-slate-500 mt-0.5 leading-snug">
                            {row.deltaDescription}
                          </div>
                          {row.linkedQueryId && (
                            <div className="text-[11px] font-mono text-[#0D9488] mt-0.5">
                              Query: {row.linkedQueryId}
                            </div>
                          )}
                        </td>

                        <td className="py-3 px-4 text-right whitespace-nowrap">
                          {isDisc ? (
                            <div className="inline-flex items-center gap-2">
                              {!row.linkedQueryId && (
                                <button
                                  type="button"
                                  onClick={() => onRaiseQueryFromRecon(row)}
                                  className="inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium text-[#0F172A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md cursor-pointer"
                                >
                                  <FileWarning
                                    className="w-3 h-3 text-[#D97706]"
                                    aria-hidden="true"
                                  />
                                  <span>Raise Query</span>
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() => onToggleReconciled(row.reconId)}
                                className={`inline-flex items-center gap-1 px-2.5 py-1.5 text-[11px] font-medium rounded-md border cursor-pointer ${
                                  row.reconciled
                                    ? 'text-slate-600 bg-slate-100 border-slate-200 hover:bg-slate-200'
                                    : 'text-white bg-[#0D9488] border-[#0D9488] hover:bg-teal-700'
                                }`}
                              >
                                <CheckCircle2 className="w-3 h-3" aria-hidden="true" />
                                <span>
                                  {row.reconciled ? 'Undo' : 'Mark Reconciled'}
                                </span>
                              </button>
                            </div>
                          ) : (
                            <span className="font-mono text-[11px] text-slate-400">
                              Auto-matched
                            </span>
                          )}
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          {filteredRecon.length > 140 && (
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] font-mono text-slate-500">
              Showing first 140 of {filteredRecon.length} reconciliation records. Export the complete reconciliation CSV in the Export Bundle tab.
            </div>
          )}
        </div>
      )}

      {/* Raw External Central Lab Transfer Table */}
      {viewMode === 'vendor_raw' && (
        <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-3 px-4 font-semibold">Accession ID</th>
                  <th className="py-3 px-3 font-semibold">Subject / Site</th>
                  <th className="py-3 px-3 font-semibold">Visit</th>
                  <th className="py-3 px-3 font-semibold">Collection Date</th>
                  <th className="py-3 px-3 font-semibold">LOINC / Test</th>
                  <th className="py-3 px-3 font-semibold text-right">Vendor Result</th>
                  <th className="py-3 px-4 font-semibold text-right">Ref Range</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredVendor.slice(0, 140).map((v) => (
                  <tr key={v.ACCESSION_ID} className="hover:bg-slate-50/70">
                    <td className="py-2.5 px-4 font-mono text-slate-600">
                      <div>{v.ACCESSION_ID}</div>
                      <div className="text-[10px] text-slate-400">{v.SPECIMEN_ID}</div>
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      <span className="font-semibold text-[#0F172A]">{v.SUBJID}</span>
                      <span className="text-slate-400 ml-1.5">{v.SITEID}</span>
                    </td>
                    <td className="py-2.5 px-3 text-slate-700">{v.VISIT}</td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">
                      {v.COLLECTION_DATE}
                    </td>
                    <td className="py-2.5 px-3 font-mono">
                      <span className="font-semibold text-[#0D9488]">{v.TESTCD}</span>
                      <span className="text-slate-400 ml-1.5">{v.LOINC}</span>
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right font-semibold text-[#0F172A]">
                      {v.RESULT_VALUE} {v.RESULT_UNIT}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right text-slate-500">
                      {v.REF_LOW}–{v.REF_HIGH}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {filteredVendor.length > 140 && (
            <div className="px-4 py-2.5 bg-slate-50 border-t border-slate-200 text-[11px] font-mono text-slate-500">
              Showing first 140 of {filteredVendor.length} Central Lab transfer rows. Download the full CSV from Export Bundle.
            </div>
          )}
        </div>
      )}
    </div>
  );
}

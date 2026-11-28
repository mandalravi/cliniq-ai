/**
 * Clinical Trial Dummy Data Generator & Multi-Artifact Workbench Page for ClinIQ AI.
 *
 * Feature Overview:
 * Central interactive workspace uniting all four clinical trial data management artifacts
 * under a deterministic, real-time synthetic study generator:
 *   1. **Clinical Trial Protocol**: Synopsis, arms, inclusion/exclusion criteria, Schedule
 *      of Assessments matrix, safety stopping rules, and central lab reference ranges.
 *   2. **CDASH-Aligned eCRF Specification & Live Edit-Check Tester**: Domain field tables
 *      and live interactive form validation across `DM`, `VS`, `AE`, `EX`, and `LB`.
 *   3. **EDC Subject & Clinical Domain Records**: Searchable listings for `DM`, `VS`, `AE`,
 *      `EX`, `LB`, interactive Data Query resolution, and slide-over Subject Casebooks.
 *   4. **External Central Lab Vendor Transfers & Side-by-Side EDC Reconciliation**: Diffing
 *      vendor transfers against EDC lab entries with one-click Query raising and sign-off.
 *   5. **Export Bundle & ClinIQ AI Bridge**: Previewing or downloading any of 12 artifacts
 *      as CSV, Markdown, or JSON (with Firestore `REPORT_PULLED` audit logging), plus
 *      launching the generated cohort directly into ClinIQ AI's Gemini 4 analyzer.
 *
 * Use Cases:
 * 1. Therapeutic Template Switching & Stress Testing: Adjusting subject counts (10–120),
 *    discrepancy injection rates (0%–35%), and PRNG seeds across Hepatology, Oncology,
 *    and Cardiology study protocols.
 * 2. End-to-End Clinical QA Prototyping: Generating realistic trial cohorts and verifying
 *    how ClinIQ AI's quality engine surfaces discrepancies and safety trajectories.
 */

import {
  ClipboardCheck,
  Database,
  FileText,
  FlaskConical,
  Package,
  Play,
  RefreshCw,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useState } from 'react';
import type { AnalysisRun } from '../../server/types/clinicalTypes';
import { EcrfSpecArtifactTab } from '../components/workbench/EcrfSpecArtifactTab';
import { EdcRecordsArtifactTab } from '../components/workbench/EdcRecordsArtifactTab';
import { ExportBundleTab } from '../components/workbench/ExportBundleTab';
import { LabReconciliationArtifactTab } from '../components/workbench/LabReconciliationArtifactTab';
import { ProtocolArtifactTab } from '../components/workbench/ProtocolArtifactTab';
import { STUDY_TEMPLATES } from '../data/studyTemplatesData';
import { triggerAnalysisRun, uploadCsvBatch } from '../services/cliniqApiClient';
import { recordAuditEvent } from '../services/governanceService';
import {
  buildExportBundleFiles,
  convertBundleToCliniqAnalyzerCsvs,
  generateWorkbenchBundle,
} from '../services/workbenchGenerator';
import type { WorkspaceUserDoc } from '../types/governanceTypes';
import type {
  EdcDataQuery,
  LabReconciliationRow,
  QueryStatus,
  TherapeuticTemplateId,
  WorkbenchConfig,
  WorkbenchDatasetBundle,
} from '../types/workbenchTypes';
import { logFunctionCall } from '../utils/logger';

interface WorkbenchPageProps {
  token: string;
  currentUser: WorkspaceUserDoc;
  onRunCompleted: (run: AnalysisRun) => void;
}

type WorkbenchTabId =
  | 'protocol'
  | 'ecrf'
  | 'edc'
  | 'reconciliation'
  | 'export';

const TEMPLATE_ORDER: TherapeuticTemplateId[] = [
  'hepatology',
  'oncology',
  'cardiology',
];

/**
 * Triggers a clean browser file download from an in-memory UTF-8 text payload.
 *
 * @param filename - Suggested file name with extension.
 * @param content - UTF-8 text body.
 * @param mimeType - MIME type string.
 */
function triggerTextFileDownload(
  filename: string,
  content: string,
  mimeType: string,
): void {
  const blob = new Blob([content], { type: mimeType });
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
 * Renders the Clinical Trial Dummy Data Generator & Multi-Artifact Workbench page.
 *
 * @param props - Express Bearer token, authenticated user profile, and run completion callback.
 * @returns Full Trial Data Workbench workspace.
 */
export function WorkbenchPage({
  token,
  currentUser,
  onRunCompleted,
}: WorkbenchPageProps) {
  const [config, setConfig] = useState<WorkbenchConfig>({
    templateId: 'hepatology',
    subjectCount: 24,
    discrepancyRatePct: 15,
    seed: 202604,
  });

  const [activeTab, setActiveTab] = useState<WorkbenchTabId>('protocol');
  const [isRunningAnalyzer, setIsRunningAnalyzer] = useState(false);
  const [analyzerError, setAnalyzerError] = useState<string | null>(null);

  // Deterministic dataset bundle regenerated whenever template, count, rate, or seed changes
  const generatedBundle = useMemo(
    () => generateWorkbenchBundle(config),
    [config],
  );

  // Mutable interactive session state for Queries & Reconciliation sign-offs
  const [queries, setQueries] = useState<EdcDataQuery[]>(generatedBundle.queries);
  const [reconciliation, setReconciliation] = useState<LabReconciliationRow[]>(
    generatedBundle.reconciliation,
  );

  useEffect(() => {
    setQueries(generatedBundle.queries);
    setReconciliation(generatedBundle.reconciliation);
  }, [generatedBundle]);

  // Live merged bundle so Export Bundle always reflects latest Query & Reconciliation updates
  const liveBundle: WorkbenchDatasetBundle = useMemo(
    () => ({
      ...generatedBundle,
      queries,
      reconciliation,
    }),
    [generatedBundle, queries, reconciliation],
  );

  const exportFiles = useMemo(
    () => buildExportBundleFiles(liveBundle),
    [liveBundle],
  );

  const openQueryCount = useMemo(
    () => queries.filter((q) => q.status === 'Open').length,
    [queries],
  );

  const discrepancyCount = useMemo(
    () => reconciliation.filter((r) => r.status !== 'Matched').length,
    [reconciliation],
  );

  /**
   * Switches the active therapeutic study template.
   *
   * @param templateId - `'hepatology' | 'oncology' | 'cardiology'`.
   */
  const handleSelectTemplate = useCallback((templateId: TherapeuticTemplateId) => {
    logFunctionCall('WorkbenchPage.handleSelectTemplate', { templateId });
    setAnalyzerError(null);
    setConfig((prev) => ({ ...prev, templateId }));
  }, []);

  /**
   * Generates a fresh random integer seed to produce a brand-new synthetic cohort.
   */
  const handleRegenerateSeed = useCallback(() => {
    const nextSeed = Math.floor(100000 + Math.random() * 899999);
    logFunctionCall('WorkbenchPage.handleRegenerateSeed', { nextSeed });
    setAnalyzerError(null);
    setConfig((prev) => ({ ...prev, seed: nextSeed }));
  }, []);

  /**
   * Updates an interactive EDC Data Query's status, site response, and resolver metadata.
   *
   * @param queryId - Target query ID.
   * @param updates - New status, response text, and resolver email.
   */
  const handleUpdateQuery = useCallback(
    (
      queryId: string,
      updates: { status: QueryStatus; siteResponse: string; resolvedBy: string },
    ) => {
      logFunctionCall('WorkbenchPage.handleUpdateQuery', {
        queryId,
        status: updates.status,
      });
      setQueries((prev) =>
        prev.map((q) => (q.queryId === queryId ? { ...q, ...updates } : q)),
      );
    },
    [],
  );

  /**
   * Toggles the interactive reconciled flag on a lab reconciliation discrepancy row.
   *
   * @param reconId - Target reconciliation row identifier.
   */
  const handleToggleReconciled = useCallback((reconId: string) => {
    logFunctionCall('WorkbenchPage.handleToggleReconciled', { reconId });
    setReconciliation((prev) =>
      prev.map((r) =>
        r.reconId === reconId ? { ...r, reconciled: !r.reconciled } : r,
      ),
    );
  }, []);

  /**
   * Creates a new linked EDC Data Query directly from a discrepant lab reconciliation row.
   *
   * @param row - Discrepant `LabReconciliationRow`.
   */
  const handleRaiseQueryFromRecon = useCallback((row: LabReconciliationRow) => {
    const newQueryId = `QRY-REC-${String(Date.now()).slice(-4)}`;
    logFunctionCall('WorkbenchPage.handleRaiseQueryFromRecon', {
      reconId: row.reconId,
      newQueryId,
      subjectId: row.subjectId,
    });

    const newQuery: EdcDataQuery = {
      queryId: newQueryId,
      domain: 'LB',
      subjectId: row.subjectId,
      siteId: row.siteId,
      visit: row.visit,
      field: `${row.testCode} (${row.status})`,
      severity:
        row.status === 'Value Mismatch' || row.status === 'Missing in EDC'
          ? 'High'
          : 'Medium',
      status: 'Open',
      openedAt: new Date().toISOString().slice(0, 10),
      ruleRef: 'RECON-LB-MANUAL',
      message: row.deltaDescription,
      siteResponse: '',
      resolvedBy: '',
    };

    setQueries((prev) => [newQuery, ...prev]);
    setReconciliation((prev) =>
      prev.map((r) =>
        r.reconId === row.reconId ? { ...r, linkedQueryId: newQueryId } : r,
      ),
    );
  }, []);

  /**
   * Downloads any workbench artifact file and records a non-blocking `REPORT_PULLED`
   * audit trail entry in Cloud Firestore.
   *
   * @param filename - Target filename.
   * @param content - UTF-8 file content.
   * @param mimeType - MIME type string.
   */
  const handleDownloadFile = useCallback(
    (filename: string, content: string, mimeType: string) => {
      logFunctionCall('WorkbenchPage.handleDownloadFile', {
        filename,
        bytes: content.length,
      });
      triggerTextFileDownload(filename, content, mimeType);
      void recordAuditEvent({
        action: 'REPORT_PULLED',
        actorUid: currentUser.uid,
        actorEmail: currentUser.email,
        actorRole: currentUser.role,
        targetType: 'report',
        targetId: `${liveBundle.template.protocolId}-${liveBundle.config.seed}`,
        targetLabel: filename,
        summary: `${currentUser.email} exported workbench artifact ${filename} (${liveBundle.template.protocolId}, seed ${liveBundle.config.seed}).`,
        metadataText: `subjects=${liveBundle.config.subjectCount}; discrepancyRatePct=${liveBundle.config.discrepancyRatePct}`,
      }).catch(() => {
        // Non-blocking audit event
      });
    },
    [currentUser, liveBundle.template.protocolId, liveBundle.config],
  );

  /**
   * Converts the current synthetic cohort into ClinIQ AI's 3-table ingestion format,
   * uploads it to `/api/ingest/upload`, executes `/api/runs`, and navigates to Dashboard.
   */
  const handleSendToAnalyzer = useCallback(async () => {
    logFunctionCall('WorkbenchPage.handleSendToAnalyzer', {
      protocolId: liveBundle.template.protocolId,
      subjects: liveBundle.dm.length,
      seed: liveBundle.config.seed,
    });
    setIsRunningAnalyzer(true);
    setAnalyzerError(null);
    try {
      const payload = convertBundleToCliniqAnalyzerCsvs(liveBundle);
      const staged = await uploadCsvBatch(token, payload);
      const completedRun = await triggerAnalysisRun(token, staged.batch_id);
      onRunCompleted(completedRun);
    } catch (err: unknown) {
      setAnalyzerError(
        err instanceof Error
          ? err.message
          : 'Unable to run ClinIQ AI analysis on the generated cohort.',
      );
    } finally {
      setIsRunningAnalyzer(false);
    }
  }, [liveBundle, token, onRunCompleted]);

  const artifactTabs: Array<{
    id: WorkbenchTabId;
    label: string;
    meta: string;
    icon: typeof FileText;
  }> = [
    {
      id: 'protocol',
      label: '1. Clinical Protocol',
      meta: liveBundle.template.protocolId,
      icon: FileText,
    },
    {
      id: 'ecrf',
      label: '2. eCRF Spec & Live Tester',
      meta: '5 domains',
      icon: ClipboardCheck,
    },
    {
      id: 'edc',
      label: '3. EDC Records & Queries',
      meta: `${openQueryCount} open`,
      icon: Database,
    },
    {
      id: 'reconciliation',
      label: '4. Central Lab Reconciliation',
      meta: `${discrepancyCount} diffs`,
      icon: FlaskConical,
    },
    {
      id: 'export',
      label: '5. Export Bundle',
      meta: `${exportFiles.length} files`,
      icon: Package,
    },
  ];

  return (
    <div className="space-y-6">
      {/* Header & Generator Control Bar */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold tracking-tight text-[#0F172A]">
              Clinical Trial Dummy Data Generator & Workbench
            </h1>
            <p className="text-xs text-slate-500 mt-1 max-w-2xl leading-relaxed">
              Generate cross-linked synthetic study artifacts—Protocol, CDASH eCRF Specification with live edit-check testing, EDC domain records & queries, and External Central Lab Reconciliation—then preview, download, or run directly in ClinIQ AI.
            </p>
          </div>

          <button
            type="button"
            disabled={isRunningAnalyzer}
            onClick={() => void handleSendToAnalyzer()}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white bg-[#0D9488] hover:bg-teal-700 disabled:opacity-60 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Play className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isRunningAnalyzer
                ? 'Analyzing Generated Cohort...'
                : 'Run Cohort in ClinIQ AI Analyzer'}
            </span>
          </button>
        </div>

        {analyzerError && (
          <div
            role="alert"
            className="p-3.5 bg-red-50 border border-red-200 rounded-md text-xs text-[#DC2626]"
          >
            {analyzerError}
          </div>
        )}

        {/* 3 Therapeutic Study Templates */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
            Therapeutic Study Template
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {TEMPLATE_ORDER.map((id) => {
              const tpl = STUDY_TEMPLATES[id];
              const active = config.templateId === id;
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => handleSelectTemplate(id)}
                  className={`text-left p-3.5 rounded-md border transition-colors cursor-pointer ${
                    active
                      ? 'bg-[#0F172A] text-white border-[#0F172A]'
                      : 'bg-slate-50/60 text-[#0F172A] border-slate-200 hover:bg-slate-100/80'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2 text-xs font-mono">
                    <span
                      className={`font-bold ${
                        active ? 'text-teal-300' : 'text-[#0D9488]'
                      }`}
                    >
                      {tpl.protocolId}
                    </span>
                    <span className={active ? 'text-slate-300' : 'text-slate-500'}>
                      {tpl.phase}
                    </span>
                  </div>
                  <div className="text-xs font-semibold mt-1">
                    {tpl.shortTitle}
                  </div>
                  <div
                    className={`text-[11px] mt-0.5 truncate ${
                      active ? 'text-slate-300' : 'text-slate-500'
                    }`}
                  >
                    {tpl.investigationalProduct} · {tpl.sites.length} sites
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Sliders & Deterministic Seed Controls */}
        <div className="pt-4 border-t border-slate-100 grid grid-cols-1 md:grid-cols-12 gap-5 items-end">
          <div className="md:col-span-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="wb-subject-count"
                className="font-medium text-[#0F172A]"
              >
                Subject Count
              </label>
              <span className="font-mono tabular-nums font-semibold text-[#0D9488]">
                {config.subjectCount} subjects
              </span>
            </div>
            <input
              id="wb-subject-count"
              type="range"
              min={10}
              max={120}
              step={2}
              value={config.subjectCount}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  subjectCount: Number(e.target.value),
                }))
              }
              className="w-full accent-[#0D9488] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-400">
              <span>10</span>
              <span>{liveBundle.lb.length} LB rows · {liveBundle.vs.length} VS rows</span>
              <span>120</span>
            </div>
          </div>

          <div className="md:col-span-4 space-y-1.5">
            <div className="flex items-center justify-between text-xs">
              <label
                htmlFor="wb-disc-rate"
                className="font-medium text-[#0F172A]"
              >
                Discrepancy Injection Rate
              </label>
              <span className="font-mono tabular-nums font-semibold text-[#D97706]">
                {config.discrepancyRatePct}%
              </span>
            </div>
            <input
              id="wb-disc-rate"
              type="range"
              min={0}
              max={35}
              step={1}
              value={config.discrepancyRatePct}
              onChange={(e) =>
                setConfig((prev) => ({
                  ...prev,
                  discrepancyRatePct: Number(e.target.value),
                }))
              }
              className="w-full accent-[#0D9488] cursor-pointer"
            />
            <div className="flex justify-between text-[10px] font-mono text-slate-400">
              <span>0% (Clean)</span>
              <span>{discrepancyCount} lab diffs · {queries.length} queries</span>
              <span>35% (Stress)</span>
            </div>
          </div>

          <div className="md:col-span-4 flex items-end gap-2">
            <div className="flex-1 space-y-1">
              <label
                htmlFor="wb-seed-input"
                className="block text-xs font-medium text-[#0F172A]"
              >
                PRNG Seed
              </label>
              <input
                id="wb-seed-input"
                type="number"
                value={config.seed}
                onChange={(e) => {
                  const parsed = parseInt(e.target.value, 10);
                  if (!Number.isNaN(parsed)) {
                    setConfig((prev) => ({ ...prev, seed: Math.abs(parsed) }));
                  }
                }}
                className="w-full px-3 py-1.5 text-xs font-mono text-[#0F172A] bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
              />
            </div>

            <button
              type="button"
              onClick={handleRegenerateSeed}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
              <span>New Seed</span>
            </button>
          </div>
        </div>
      </section>

      {/* 5 Artifact Workspace Tabs */}
      <nav
        aria-label="Trial workbench artifacts"
        className="flex flex-wrap items-center gap-2 border-b border-slate-200 pb-3"
      >
        {artifactTabs.map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => {
                logFunctionCall('WorkbenchPage.selectArtifactTab', {
                  tab: tab.id,
                });
                setActiveTab(tab.id);
              }}
              aria-current={active ? 'page' : undefined}
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                active
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
              }`}
            >
              <Icon
                className={`w-3.5 h-3.5 ${
                  active ? 'text-teal-300' : 'text-slate-400'
                }`}
                aria-hidden="true"
              />
              <span>{tab.label}</span>
              <span
                className={`font-mono text-[11px] tabular-nums ${
                  active ? 'text-teal-200' : 'text-slate-400'
                }`}
              >
                {tab.meta}
              </span>
            </button>
          );
        })}
      </nav>

      {/* Active Artifact View */}
      {activeTab === 'protocol' && (
        <ProtocolArtifactTab
          template={liveBundle.template}
          config={liveBundle.config}
          onDownloadFile={handleDownloadFile}
        />
      )}

      {activeTab === 'ecrf' && (
        <EcrfSpecArtifactTab
          template={liveBundle.template}
          onDownloadFile={handleDownloadFile}
        />
      )}

      {activeTab === 'edc' && (
        <EdcRecordsArtifactTab
          bundle={liveBundle}
          queries={queries}
          reviewerEmail={currentUser.email}
          onUpdateQuery={handleUpdateQuery}
        />
      )}

      {activeTab === 'reconciliation' && (
        <LabReconciliationArtifactTab
          transferBatchId={liveBundle.transferBatchId}
          vendorLabs={liveBundle.vendorLabs}
          reconciliation={reconciliation}
          onToggleReconciled={handleToggleReconciled}
          onRaiseQueryFromRecon={handleRaiseQueryFromRecon}
        />
      )}

      {activeTab === 'export' && (
        <ExportBundleTab
          files={exportFiles}
          isRunningAnalyzer={isRunningAnalyzer}
          onDownloadFile={handleDownloadFile}
          onSendToAnalyzer={() => void handleSendToAnalyzer()}
        />
      )}
    </div>
  );
}

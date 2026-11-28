/**
 * Screen 2 — Clinical Trial CSV Upload & PII Guardrail Console.
 *
 * Feature Overview:
 * Provides clinical data managers with two fast ingestion paths into ClinIQ AI:
 * (1) a one-click **"Use sample dataset & run analysis"** workflow that stages the
 * seeded 60-subject synthetic trial cohort (`PT-1001`..`PT-1060`, ~1,800 lab records,
 * 9 adverse events, 12 planted ground-truth quality flags) and runs the full detection
 * and Gemini 4 explanation pipeline; and (2) three interactive CSV drag-and-drop / file
 * picker dropzones (`subjects.csv`, `labs.csv`, `adverse_events.csv`) with live header
 * inspection and sample CSV downloads. Includes an interactive **"Test PII Guardrail
 * (HTTP 422)"** control that submits a payload containing forbidden `name` and `dob`
 * columns to demonstrate immediate server-side HTTP `422` rejection before persistence.
 *
 * Use Cases:
 * 1. One-Click Demo Execution: Loading the synthetic clinical trial dataset and
 *    launching an end-to-end rules + anomaly + Gemini 4 run in a single click.
 * 2. Custom Trial CSV Upload: Dropping three protocol-compliant CSV files, previewing
 *    detected headers and row counts, and triggering analysis.
 * 3. PII Guardrail Verification: Demonstrating live HTTP `422` rejection with exact
 *    offending column names (`name`, `dob`, `phone`, `email`, `address`, `ssn`, `mrn`).
 */

import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  Download,
  FileSpreadsheet,
  Play,
  ShieldAlert,
  Upload,
} from 'lucide-react';
import { ChangeEvent, DragEvent, useState } from 'react';
import type { AnalysisRun } from '../../server/types/clinicalTypes';
import { APP_CONFIG } from '../config/appConfig';
import {
  CliniqApiError,
  downloadSampleCsvFile,
  loadSampleBatch,
  type PiiViolation,
  triggerAnalysisRun,
  uploadCsvBatch,
} from '../services/cliniqApiClient';
import { logFunctionCall } from '../utils/logger';

interface UploadPageProps {
  token: string;
  activeRun: AnalysisRun | null;
  onRunCompleted: (run: AnalysisRun) => void;
  onNavigateDashboard: () => void;
}

type CsvSlotKey = 'subjects' | 'labs' | 'adverse_events';

interface CsvSlotState {
  filename: string;
  content: string;
  headers: string[];
  rowCount: number;
}

interface SlotDefinition {
  key: CsvSlotKey;
  title: string;
  filename: string;
  expectedColumns: string;
  sampleTable: 'subjects' | 'labs' | 'adverse_events';
}

const CSV_SLOTS: SlotDefinition[] = [
  {
    key: 'subjects',
    title: 'Subjects Table',
    filename: 'subjects.csv',
    expectedColumns: 'subject_id, site_id, arm, enrol_date, age_group, sex',
    sampleTable: 'subjects',
  },
  {
    key: 'labs',
    title: 'Laboratory Results',
    filename: 'labs.csv',
    expectedColumns: 'subject_id, visit_week, visit_date, test_name, value, unit',
    sampleTable: 'labs',
  },
  {
    key: 'adverse_events',
    title: 'Adverse Events',
    filename: 'adverse_events.csv',
    expectedColumns:
      'ae_id, subject_id, ae_term, start_date, end_date, serious, severity, related',
    sampleTable: 'adverse_events',
  },
];

const PIPELINE_STEPS = [
  'Staging CSV tables & enforcing HTTP 422 PII header blocklist',
  'Running 8 deterministic protocol rules & 3 statistical / cross-signal detectors',
  'Scoring triage urgency with gemini-decision-1 & grounding explanations with gemini-4-hydrogen',
  'Verifying numeric citations & generating executive clinical QA summary',
];

/**
 * Extracts header column names and approximate data row count from raw CSV text.
 *
 * @param content - Raw UTF-8 CSV file string.
 * @returns Parsed header list and non-empty data row count.
 */
function inspectCsvPreview(content: string): { headers: string[]; rowCount: number } {
  const lines = content
    .replace(/\r\n/g, '\n')
    .replace(/\r/g, '\n')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line.length > 0);
  if (lines.length === 0) {
    return { headers: [], rowCount: 0 };
  }
  const headers = lines[0]
    .split(',')
    .map((col) => col.trim().replace(/^"|"$/g, ''));
  return {
    headers,
    rowCount: Math.max(0, lines.length - 1),
  };
}

/**
 * Renders the Upload & PII Guardrail screen (Screen 2).
 *
 * @param props - Auth token, optional current run, completion callback, and dashboard nav.
 * @returns Clinical CSV ingestion workspace layout.
 */
export function UploadPage({
  token,
  activeRun,
  onRunCompleted,
  onNavigateDashboard,
}: UploadPageProps) {
  const [slots, setSlots] = useState<Record<CsvSlotKey, CsvSlotState | null>>({
    subjects: null,
    labs: null,
    adverse_events: null,
  });
  const [dragTarget, setDragTarget] = useState<CsvSlotKey | null>(null);
  const [busyMode, setBusyMode] = useState<
    null | 'sample' | 'custom' | 'pii_test'
  >(null);
  const [activeStepIdx, setActiveStepIdx] = useState<number>(0);
  const [piiAlert, setPiiAlert] = useState<{
    message: string;
    violations: PiiViolation[];
  } | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  /**
   * Reads a dropped or selected `.csv` File into component state for the given table slot.
   *
   * @param slotKey - Target CSV table slot.
   * @param file - Browser `File` object.
   */
  const handleReadFile = async (slotKey: CsvSlotKey, file: File) => {
    logFunctionCall('UploadPage.handleReadFile', {
      slotKey,
      filename: file.name,
      size: file.size,
    });
    setPiiAlert(null);
    setErrorMessage(null);
    try {
      const content = await file.text();
      const preview = inspectCsvPreview(content);
      setSlots((prev) => ({
        ...prev,
        [slotKey]: {
          filename: file.name,
          content,
          headers: preview.headers,
          rowCount: preview.rowCount,
        },
      }));
    } catch {
      setErrorMessage(`Unable to read ${file.name}. Please select a valid UTF-8 CSV file.`);
    }
  };

  /**
   * Handles native file input change for a CSV slot.
   *
   * @param slotKey - Target table slot.
   * @param event - Input change event.
   */
  const handleFileInputChange = (
    slotKey: CsvSlotKey,
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    if (file) {
      void handleReadFile(slotKey, file);
    }
    event.target.value = '';
  };

  /**
   * Handles file drop onto a CSV dropzone slot.
   *
   * @param slotKey - Target table slot.
   * @param event - React drag event.
   */
  const handleDrop = (slotKey: CsvSlotKey, event: DragEvent<HTMLLabelElement>) => {
    event.preventDefault();
    setDragTarget(null);
    const file = event.dataTransfer.files?.[0];
    if (file) {
      void handleReadFile(slotKey, file);
    }
  };

  /**
   * Stages the seeded 60-subject synthetic trial dataset and triggers a full analysis run.
   */
  const handleRunSampleDataset = async () => {
    logFunctionCall('UploadPage.handleRunSampleDataset', {});
    setPiiAlert(null);
    setErrorMessage(null);
    setBusyMode('sample');
    setActiveStepIdx(0);
    try {
      const batch = await loadSampleBatch(token);
      setActiveStepIdx(1);
      const timer = window.setTimeout(() => setActiveStepIdx(2), 650);
      try {
        const run = await triggerAnalysisRun(token, batch.batch_id);
        setActiveStepIdx(3);
        onRunCompleted(run);
      } finally {
        window.clearTimeout(timer);
      }
    } catch (err: unknown) {
      handleApiFailure(err);
    } finally {
      setBusyMode(null);
    }
  };

  /**
   * Uploads the three user-supplied CSV files, validates PII headers on the server,
   * and launches a full quality analysis run.
   */
  const handleRunCustomCsvs = async () => {
    logFunctionCall('UploadPage.handleRunCustomCsvs', {
      hasSubjects: Boolean(slots.subjects),
      hasLabs: Boolean(slots.labs),
      hasAes: Boolean(slots.adverse_events),
    });
    if (!slots.subjects || !slots.labs || !slots.adverse_events) {
      setErrorMessage(
        'Please provide all three CSV files (subjects.csv, labs.csv, adverse_events.csv) before running analysis.',
      );
      return;
    }

    setPiiAlert(null);
    setErrorMessage(null);
    setBusyMode('custom');
    setActiveStepIdx(0);
    try {
      const batch = await uploadCsvBatch(token, {
        subjectsCsv: slots.subjects.content,
        labsCsv: slots.labs.content,
        adverseEventsCsv: slots.adverse_events.content,
        sourceLabel: `Uploaded CSV Batch (${slots.subjects.filename})`,
      });
      setActiveStepIdx(1);
      const timer = window.setTimeout(() => setActiveStepIdx(2), 650);
      try {
        const run = await triggerAnalysisRun(token, batch.batch_id);
        setActiveStepIdx(3);
        onRunCompleted(run);
      } finally {
        window.clearTimeout(timer);
      }
    } catch (err: unknown) {
      handleApiFailure(err);
    } finally {
      setBusyMode(null);
    }
  };

  /**
   * Sends a deliberately non-compliant CSV containing forbidden PII columns (`name`, `dob`)
   * to `POST /api/ingest/upload` to verify live HTTP `422` guardrail enforcement.
   */
  const handleTestPiiGuardrail = async () => {
    logFunctionCall('UploadPage.handleTestPiiGuardrail', {});
    setPiiAlert(null);
    setErrorMessage(null);
    setBusyMode('pii_test');
    try {
      await uploadCsvBatch(token, {
        subjectsCsv:
          'subject_id,name,dob,site_id,arm,enrol_date,age_group,sex\nPT-9001,Jane Doe,1980-04-12,SITE-01,DrugA,2026-01-10,40-49,F\n',
        labsCsv:
          'subject_id,visit_week,visit_date,test_name,value,unit\nPT-9001,0,2026-01-10,alt,24,U/L\n',
        adverseEventsCsv:
          'ae_id,subject_id,ae_term,start_date,end_date,serious,severity,related\n',
        sourceLabel: 'PII Guardrail Verification Test',
      });
    } catch (err: unknown) {
      handleApiFailure(err);
    } finally {
      setBusyMode(null);
    }
  };

  /**
   * Routes structured API errors into either the HTTP `422` PII Rejection Banner or a
   * clear inline error alert.
   *
   * @param err - Caught unknown exception.
   */
  const handleApiFailure = (err: unknown) => {
    if (err instanceof CliniqApiError) {
      if (err.status === 422 && err.violations && err.violations.length > 0) {
        setPiiAlert({
          message: err.message,
          violations: err.violations,
        });
        return;
      }
      setErrorMessage(err.message);
      return;
    }
    setErrorMessage(
      err instanceof Error
        ? err.message
        : 'Unexpected error while ingesting clinical trial data.',
    );
  };

  /**
   * Triggers download of a synthetic sample CSV file from the backend.
   *
   * @param table - Target sample CSV table identifier.
   */
  const handleDownloadSample = async (
    table: 'subjects' | 'labs' | 'adverse_events' | 'pii_test',
  ) => {
    logFunctionCall('UploadPage.handleDownloadSample', { table });
    try {
      await downloadSampleCsvFile(token, table);
    } catch (err: unknown) {
      handleApiFailure(err);
    }
  };

  const allSlotsReady = Boolean(
    slots.subjects && slots.labs && slots.adverse_events,
  );
  const isBusy = busyMode !== null;

  return (
    <div className="space-y-8">
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <h1 className="text-2xl font-bold tracking-tight text-[#0F172A]">
            Upload Clinical Trial Tables
          </h1>
          <p className="text-sm text-slate-600 max-w-2xl leading-relaxed">
            Stage de-identified subject, laboratory, and adverse event CSV exports to run
            deterministic protocol checks, statistical anomaly detection, and evidence-grounded
            Gemini 4 triage explanations.
          </p>
        </div>

        {activeRun && (
          <button
            type="button"
            onClick={() => {
              logFunctionCall('UploadPage.onNavigateDashboard', {
                runId: activeRun.run_id,
              });
              onNavigateDashboard();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-[#0F172A] bg-white border border-slate-300 hover:bg-slate-50 rounded-md transition-colors cursor-pointer self-start md:self-auto whitespace-nowrap"
          >
            <span>Return to active run ({activeRun.run_id})</span>
            <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* HTTP 422 PII Guardrail Rejection Alert */}
      {piiAlert && (
        <div
          role="alert"
          className="bg-red-50 border border-red-200 rounded-lg p-5 space-y-3"
        >
          <div className="flex items-start gap-3">
            <ShieldAlert
              className="w-5 h-5 text-[#DC2626] shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <div className="space-y-1 flex-1 min-w-0">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <h2 className="text-sm font-semibold text-[#DC2626]">
                  HTTP 422 — Upload Blocked by PII Guardrail
                </h2>
                <span className="text-xs font-mono text-red-700">
                  PII_COLUMN_REJECTED
                </span>
              </div>
              <p className="text-xs text-red-900 leading-relaxed">
                {piiAlert.message} Remove direct identifier columns and re-upload de-identified
                CSV tables only. No rows were staged or persisted.
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-red-200/80 grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
            {piiAlert.violations.map((v) => (
              <div key={v.table} className="font-mono text-red-900">
                <span className="font-semibold">{v.table}:</span>{' '}
                <span>{v.forbidden_columns.join(', ')}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* General API / Runtime Error Alert */}
      {errorMessage && (
        <div
          role="alert"
          className="bg-amber-50 border border-amber-200 rounded-lg p-4 flex items-start gap-3 text-xs text-amber-950"
        >
          <AlertTriangle
            className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5"
            aria-hidden="true"
          />
          <div className="space-y-1">
            <div className="font-semibold text-[#0F172A]">Analysis request could not complete</div>
            <p className="leading-relaxed text-amber-900">{errorMessage}</p>
          </div>
        </div>
      )}

      {/* Primary Quick-Start Hero Card: Seeded Synthetic Cohort */}
      <section className="bg-white border border-slate-200 rounded-lg p-6 sm:p-7 space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div className="space-y-2 max-w-2xl">
            <div className="text-xs font-mono text-[#0D9488] font-medium">
              Recommended Quick Start · Seeded Synthetic Trial Cohort
            </div>
            <h2 className="text-lg font-semibold text-[#0F172A]">
              Run ClinIQ AI on the 60-Subject Synthetic Clinical Trial Dataset
            </h2>
            <p className="text-sm text-slate-600 leading-relaxed">
              Stages <span className="font-mono tabular-nums text-slate-900">60</span>{' '}
              subjects (<span className="font-mono">PT-1001</span>–
              <span className="font-mono">PT-1060</span>),{' '}
              <span className="font-mono tabular-nums text-slate-900">1,800</span>{' '}
              longitudinal lab rows across Weeks 0–12, and{' '}
              <span className="font-mono tabular-nums text-slate-900">9</span> adverse
              events containing all{' '}
              <span className="font-mono tabular-nums text-slate-900">12</span> planted
              ground-truth flags (4 High, 5 Medium, 3 Low), including cross-signal hepatic
              correlation on <span className="font-mono">PT-1048</span>.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3 shrink-0">
            <button
              type="button"
              disabled={isBusy}
              onClick={handleRunSampleDataset}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0D9488] hover:bg-teal-700 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              <Play className="w-4 h-4" aria-hidden="true" />
              <span>
                {busyMode === 'sample'
                  ? 'Running quality pipeline...'
                  : 'Use sample dataset & run analysis'}
              </span>
            </button>

            <button
              type="button"
              disabled={isBusy}
              onClick={handleTestPiiGuardrail}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-medium text-slate-700 bg-white border border-slate-300 hover:bg-slate-50 disabled:opacity-60 rounded-md transition-colors cursor-pointer"
            >
              <ShieldAlert className="w-3.5 h-3.5 text-[#DC2626]" aria-hidden="true" />
              <span>
                {busyMode === 'pii_test'
                  ? 'Testing guardrail...'
                  : 'Test PII Guardrail (HTTP 422)'}
              </span>
            </button>
          </div>
        </div>

        {/* Live Pipeline Execution Progress */}
        {isBusy && busyMode !== 'pii_test' && (
          <div className="pt-5 border-t border-slate-200 space-y-2.5">
            <div className="text-xs font-semibold text-[#0F172A]">
              Executing server-side analysis pipeline
            </div>
            <ol className="grid grid-cols-1 md:grid-cols-2 gap-2 text-xs">
              {PIPELINE_STEPS.map((label, idx) => {
                const isDone = idx < activeStepIdx;
                const isCurrent = idx === activeStepIdx;
                return (
                  <li
                    key={label}
                    className={`flex items-start gap-2 ${
                      isDone
                        ? 'text-[#0D9488]'
                        : isCurrent
                          ? 'text-[#0F172A] font-medium'
                          : 'text-slate-400'
                    }`}
                  >
                    <span className="font-mono tabular-nums shrink-0">
                      0{idx + 1}.
                    </span>
                    <span>{label}</span>
                  </li>
                );
              })}
            </ol>
          </div>
        )}
      </section>

      {/* Custom 3-Table CSV Dropzones */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-semibold text-[#0F172A]">
              Or Upload Custom De-Identified CSV Tables
            </h2>
            <p className="text-xs text-slate-500 mt-0.5">
              Blocked PII headers ({APP_CONFIG.guardrails.forbiddenPiiColumns.join(', ')}) are
              rejected with HTTP 422 before staging.
            </p>
          </div>

          <button
            type="button"
            onClick={() => void handleDownloadSample('pii_test')}
            className="inline-flex items-center gap-1.5 text-xs text-slate-600 hover:text-[#0F172A] underline cursor-pointer self-start sm:self-auto"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Download sample PII-violation CSV</span>
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
          {CSV_SLOTS.map((slot) => {
            const loaded = slots[slot.key];
            const isDragging = dragTarget === slot.key;
            return (
              <div
                key={slot.key}
                className="bg-white border border-slate-200 rounded-lg p-5 flex flex-col justify-between space-y-4"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-semibold text-[#0F172A]">
                      {slot.title}
                    </h3>
                    <span className="text-xs font-mono text-slate-500">
                      {slot.filename}
                    </span>
                  </div>
                  <p className="text-[11px] font-mono text-slate-500 leading-relaxed">
                    {slot.expectedColumns}
                  </p>
                </div>

                <label
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragTarget(slot.key);
                  }}
                  onDragLeave={() => setDragTarget(null)}
                  onDrop={(e) => handleDrop(slot.key, e)}
                  className={`block border border-dashed rounded-md p-5 text-center transition-colors cursor-pointer ${
                    isDragging
                      ? 'border-[#0D9488] bg-teal-50/40'
                      : loaded
                        ? 'border-teal-300 bg-teal-50/20'
                        : 'border-slate-300 hover:border-slate-400 bg-slate-50/50'
                  }`}
                >
                  <input
                    type="file"
                    accept=".csv,text/csv"
                    onChange={(e) => handleFileInputChange(slot.key, e)}
                    className="sr-only"
                  />
                  {loaded ? (
                    <div className="space-y-1.5">
                      <CheckCircle2
                        className="w-5 h-5 text-[#0D9488] mx-auto"
                        aria-hidden="true"
                      />
                      <div className="text-xs font-medium text-[#0F172A] truncate">
                        {loaded.filename}
                      </div>
                      <div className="text-[11px] font-mono tabular-nums text-slate-500">
                        {loaded.rowCount} rows · {loaded.headers.length} columns
                      </div>
                    </div>
                  ) : (
                    <div className="space-y-1.5">
                      <Upload
                        className="w-5 h-5 text-slate-400 mx-auto"
                        aria-hidden="true"
                      />
                      <div className="text-xs font-medium text-slate-700">
                        Drop CSV or click to browse
                      </div>
                      <div className="text-[11px] text-slate-400">
                        UTF-8 CSV with header row
                      </div>
                    </div>
                  )}
                </label>

                <div className="flex items-center justify-between pt-2 border-t border-slate-100 text-xs">
                  <button
                    type="button"
                    onClick={() => void handleDownloadSample(slot.sampleTable)}
                    className="inline-flex items-center gap-1.5 text-[#0D9488] hover:underline cursor-pointer"
                  >
                    <FileSpreadsheet className="w-3.5 h-3.5" aria-hidden="true" />
                    <span>Download sample {slot.filename}</span>
                  </button>
                  {loaded && (
                    <button
                      type="button"
                      onClick={() =>
                        setSlots((prev) => ({ ...prev, [slot.key]: null }))
                      }
                      className="text-slate-400 hover:text-slate-700 cursor-pointer"
                    >
                      Clear
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="flex items-center justify-end">
          <button
            type="button"
            disabled={!allSlotsReady || isBusy}
            onClick={handleRunCustomCsvs}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F172A] hover:bg-slate-800 disabled:opacity-40 disabled:cursor-not-allowed rounded-md transition-colors cursor-pointer"
          >
            <Play className="w-4 h-4" aria-hidden="true" />
            <span>
              {busyMode === 'custom'
                ? 'Validating & analyzing CSVs...'
                : 'Validate PII & run analysis on uploaded CSVs'}
            </span>
          </button>
        </div>
      </section>
    </div>
  );
}

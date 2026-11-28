/**
 * Client-Side HTTP API Client for ClinIQ AI Express Backend.
 *
 * Feature Overview:
 * Encapsulates all client-to-server requests against `/api/*` using `fetch` with
 * server-verified `Authorization: Bearer <token>` headers held strictly in React
 * memory (never written to `localStorage` or `sessionStorage`). Preserves structured
 * HTTP `422` PII guardrail violation payloads and upstream Gemini API error messages
 * so UI components can display actionable alerts without silent fallbacks.
 *
 * Use Cases:
 * 1. Reviewer Sign-In: Authenticating allow-listed clinical reviewers via `/api/auth/session`.
 * 2. CSV Ingestion & PII Enforcement: Uploading raw CSV text or triggering sample datasets.
 * 3. Analysis Runs & Longitudinal Labs: Executing detection + Gemini 4 explanations and
 *    fetching subject lab trajectories for the Detail Drawer chart.
 * 4. Human Reviews & Report Downloads: Submitting decisions and downloading CSV/JSON reports.
 */

import type {
  AdverseEventRecord,
  AnalysisRun,
  AuthenticatedReviewer,
  EnrichedFinding,
  LabRecord,
  ReviewDecision,
  ReviewRecord,
  RunKpis,
  SubjectRecord,
} from '../../server/types/clinicalTypes';
import { logFunctionCall } from '../utils/logger';

export interface PiiViolation {
  table: string;
  forbidden_columns: string[];
}

/**
 * Structured API error preserving HTTP status code and optional PII guardrail violations.
 */
export class CliniqApiError extends Error {
  public readonly status: number;
  public readonly code?: string;
  public readonly violations?: PiiViolation[];

  constructor(
    message: string,
    status: number,
    code?: string,
    violations?: PiiViolation[],
  ) {
    super(message);
    this.name = 'CliniqApiError';
    this.status = status;
    this.code = code;
    this.violations = violations;
  }
}

/**
 * Performs an authenticated JSON request against the ClinIQ AI backend.
 *
 * @param url - API route path beginning with `/api/`.
 * @param token - Optional in-memory Bearer token.
 * @param options - Standard fetch RequestInit options.
 * @returns Parsed JSON response typed as `T`.
 */
async function apiJson<T>(
  url: string,
  token: string | null,
  options: RequestInit = {},
): Promise<T> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(options.headers as Record<string, string> | undefined),
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const res = await fetch(url, { ...options, headers });
  const text = await res.text();
  let body: Record<string, unknown> = {};
  if (text) {
    try {
      body = JSON.parse(text) as Record<string, unknown>;
    } catch {
      body = { error: text };
    }
  }

  if (!res.ok) {
    throw new CliniqApiError(
      typeof body.error === 'string'
        ? body.error
        : `Request failed with HTTP ${res.status}`,
      res.status,
      typeof body.code === 'string' ? body.code : undefined,
      Array.isArray(body.violations)
        ? (body.violations as PiiViolation[])
        : undefined,
    );
  }

  return body as T;
}

/**
 * Fetches prototype allow-list email hints for the clinical sign-in screen.
 *
 * @returns Allow-listed reviewer emails and clinical prototype notice.
 */
export async function fetchAllowListHint(): Promise<{
  concept_notice: string;
  allow_listed_emails: string[];
}> {
  logFunctionCall('cliniqApiClient.fetchAllowListHint', {});
  return apiJson('/api/auth/allowlist-hint', null);
}

/**
 * Signs in a clinical reviewer against the server allow-list and returns a Bearer token.
 *
 * @param email - Reviewer email address.
 * @returns Session Bearer token and reviewer profile.
 */
export async function signInReviewer(email: string): Promise<{
  token: string;
  reviewer: AuthenticatedReviewer;
}> {
  logFunctionCall('cliniqApiClient.signInReviewer', { email });
  return apiJson('/api/auth/session', null, {
    method: 'POST',
    body: JSON.stringify({ email }),
  });
}

/**
 * Exchanges a verified Firebase Auth ID token for a server-managed Express Bearer session.
 *
 * @param idToken - Raw JWT string returned by `firebaseUser.getIdToken()`.
 * @param roleLabel - Display label for the approved RBAC role.
 * @returns Express session Bearer token and reviewer profile.
 */
export async function exchangeFirebaseIdToken(
  idToken: string,
  roleLabel: string,
): Promise<{
  token: string;
  reviewer: AuthenticatedReviewer;
}> {
  logFunctionCall('cliniqApiClient.exchangeFirebaseIdToken', {
    roleLabel,
    tokenLength: idToken.length,
  });
  return apiJson('/api/auth/firebase-session', null, {
    method: 'POST',
    body: JSON.stringify({ idToken, roleLabel }),
  });
}

/**
 * Revokes the current reviewer Bearer session on the server.
 *
 * @param token - Active Bearer token.
 */
export async function signOutReviewer(token: string): Promise<void> {
  logFunctionCall('cliniqApiClient.signOutReviewer', {});
  await apiJson('/api/auth/logout', token, { method: 'POST' });
}

/**
 * Uploads three raw CSV payloads to `/api/ingest/upload` for PII validation and staging.
 *
 * @param token - Active reviewer Bearer token.
 * @param payload - Raw CSV contents and batch label.
 * @returns Staged batch metadata with row counts.
 */
export async function uploadCsvBatch(
  token: string,
  payload: {
    subjectsCsv: string;
    labsCsv: string;
    adverseEventsCsv: string;
    sourceLabel?: string;
  },
): Promise<{
  batch_id: string;
  source_label: string;
  counts: { subjects: number; labs: number; adverse_events: number };
  uploaded_at: string;
}> {
  logFunctionCall('cliniqApiClient.uploadCsvBatch', {
    sourceLabel: payload.sourceLabel ?? 'Uploaded CSV Batch',
    subjectsLen: payload.subjectsCsv.length,
    labsLen: payload.labsCsv.length,
    aesLen: payload.adverseEventsCsv.length,
  });
  return apiJson('/api/ingest/upload', token, {
    method: 'POST',
    body: JSON.stringify(payload),
  });
}

/**
 * Stages the deterministic 60-subject synthetic clinical trial sample dataset.
 *
 * @param token - Active reviewer Bearer token.
 * @returns Staged sample batch metadata.
 */
export async function loadSampleBatch(token: string): Promise<{
  batch_id: string;
  source_label: string;
  counts: { subjects: number; labs: number; adverse_events: number };
  uploaded_at: string;
}> {
  logFunctionCall('cliniqApiClient.loadSampleBatch', {});
  return apiJson('/api/ingest/sample', token, { method: 'POST' });
}

/**
 * Executes a full quality analysis run (rules + anomaly + Gemini 4 gating & explanations).
 *
 * @param token - Active reviewer Bearer token.
 * @param batchId - Staged batch identifier.
 * @returns Completed `AnalysisRun`.
 */
export async function triggerAnalysisRun(
  token: string,
  batchId: string,
): Promise<AnalysisRun> {
  logFunctionCall('cliniqApiClient.triggerAnalysisRun', { batchId });
  return apiJson('/api/runs', token, {
    method: 'POST',
    body: JSON.stringify({ batch_id: batchId }),
  });
}

/**
 * Fetches longitudinal lab records and adverse events for a subject within an active run.
 *
 * @param token - Active reviewer Bearer token.
 * @param runId - Active run identifier.
 * @param subjectId - Subject ID (e.g. `PT-1048`).
 * @returns Subject profile, longitudinal labs, and adverse events.
 */
export async function fetchSubjectLabs(
  token: string,
  runId: string,
  subjectId: string,
): Promise<{
  subject: SubjectRecord | null;
  labs: LabRecord[];
  adverse_events: AdverseEventRecord[];
}> {
  logFunctionCall('cliniqApiClient.fetchSubjectLabs', { runId, subjectId });
  return apiJson(
    `/api/runs/${encodeURIComponent(runId)}/subjects/${encodeURIComponent(subjectId)}/labs`,
    token,
  );
}

/**
 * Appends a human-in-the-loop review decision and note to a specific finding.
 *
 * @param token - Active reviewer Bearer token.
 * @param findingId - Finding identifier.
 * @param decision - `Confirm` | `Dismiss` | `Needs follow-up`.
 * @param note - Free-text reviewer justification note.
 * @returns Updated finding, newly created review entry, and refreshed run KPIs.
 */
export async function submitFindingReview(
  token: string,
  findingId: string,
  decision: ReviewDecision,
  note: string,
): Promise<{
  finding: EnrichedFinding;
  review: ReviewRecord;
  kpis: RunKpis;
}> {
  logFunctionCall('cliniqApiClient.submitFindingReview', { findingId, decision });
  return apiJson(`/api/findings/${encodeURIComponent(findingId)}/review`, token, {
    method: 'POST',
    body: JSON.stringify({ decision, note }),
  });
}

/**
 * Downloads a review-ready CSV or JSON report for an analysis run using Bearer auth.
 *
 * @param token - Active reviewer Bearer token.
 * @param runId - Run identifier.
 * @param format - `'csv'` or `'json'`.
 */
export async function downloadRunReport(
  token: string,
  runId: string,
  format: 'csv' | 'json',
): Promise<void> {
  logFunctionCall('cliniqApiClient.downloadRunReport', { runId, format });
  const res = await fetch(
    `/api/runs/${encodeURIComponent(runId)}/report?format=${format}`,
    {
      headers: { Authorization: `Bearer ${token}` },
    },
  );
  if (!res.ok) {
    throw new CliniqApiError(
      `Failed to export ${format.toUpperCase()} report (HTTP ${res.status}).`,
      res.status,
    );
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `cliniq_review_report_${runId}.${format}`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

/**
 * Downloads one of the synthetic sample CSV files (`subjects`, `labs`, `adverse_events`, `pii_test`).
 *
 * @param token - Active reviewer Bearer token.
 * @param table - Target CSV table name.
 */
export async function downloadSampleCsvFile(
  token: string,
  table: 'subjects' | 'labs' | 'adverse_events' | 'pii_test',
): Promise<void> {
  logFunctionCall('cliniqApiClient.downloadSampleCsvFile', { table });
  const res = await fetch(`/api/ingest/sample-csv/${table}`, {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new CliniqApiError(
      `Failed to download sample CSV (HTTP ${res.status}).`,
      res.status,
    );
  }
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = table === 'pii_test' ? 'pii_violation_subjects.csv' : `${table}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export interface DesktopPackageManifest {
  filename: string;
  rootFolder: string;
  fileCount: number;
  uncompressedBytes: number;
  includedDirectories: string[];
  includedRootFiles: string[];
  excludedPatterns: string[];
  nodeRequirement: string;
}

/**
 * Fetches metadata describing the downloadable local desktop `.zip` package.
 *
 * @param token - Active reviewer Bearer token.
 * @returns `DesktopPackageManifest` from Express backend.
 */
export async function fetchDesktopPackageManifest(
  token: string,
): Promise<DesktopPackageManifest> {
  logFunctionCall('cliniqApiClient.fetchDesktopPackageManifest', {});
  return apiJson('/api/package/manifest', token);
}

/**
 * Downloads the complete runnable local desktop `.zip` archive using Bearer auth.
 *
 * @param token - Active reviewer Bearer token.
 * @returns Downloaded filename and byte size.
 */
export async function downloadDesktopPackageZip(
  token: string,
): Promise<{ filename: string; bytes: number }> {
  logFunctionCall('cliniqApiClient.downloadDesktopPackageZip', {});
  const res = await fetch('/api/package/download-zip', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new CliniqApiError(
      `Failed to download local desktop .zip package (HTTP ${res.status}).`,
      res.status,
    );
  }
  const blob = await res.blob();
  const filename = 'cliniq-ai-desktop-package.zip';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { filename, bytes: blob.size };
}

/**
 * Downloads the pre-rendered 1080p product demo MP4 (`cliniq-ai-demo.mp4`).
 *
 * @param token - Active reviewer Bearer token.
 * @returns Downloaded filename and byte size.
 */
export async function downloadBaseDemoVideo(
  token: string,
): Promise<{ filename: string; bytes: number }> {
  logFunctionCall('cliniqApiClient.downloadBaseDemoVideo', {});
  const res = await fetch('/api/package/demo-video', {
    headers: { Authorization: `Bearer ${token}` },
  });
  if (!res.ok) {
    throw new CliniqApiError(
      `Failed to download demo video (HTTP ${res.status}).`,
      res.status,
    );
  }
  const blob = await res.blob();
  const filename = 'cliniq-ai-demo.mp4';
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
  return { filename, bytes: blob.size };
}

/**
 * Calls the Express backend to synthesize 6-scene Gemini TTS narration, mux it with
 * the 1080p storyboard slides via FFmpeg, triggers MP4 download, and returns a
 * Blob URL for immediate inline playback.
 *
 * @param token - Active reviewer Bearer token.
 * @returns Blob URL for `<video>`, filename, byte size, and duration in seconds.
 */
export async function generateAndFetchNarratedVideo(token: string): Promise<{
  blobUrl: string;
  filename: string;
  bytes: number;
  durationSec: number | null;
}> {
  logFunctionCall('cliniqApiClient.generateAndFetchNarratedVideo', {});
  const res = await fetch('/api/package/generate-narrated-video', {
    method: 'POST',
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!res.ok) {
    const text = await res.text();
    let errorMsg = `Failed to generate narrated demo video (HTTP ${res.status}).`;
    let code: string | undefined;
    if (text) {
      try {
        const parsed = JSON.parse(text) as Record<string, unknown>;
        if (typeof parsed.error === 'string') errorMsg = parsed.error;
        if (typeof parsed.code === 'string') code = parsed.code;
      } catch {
        errorMsg = text;
      }
    }
    throw new CliniqApiError(errorMsg, res.status, code);
  }

  const durationHeader = res.headers.get('X-Video-Duration-Sec');
  const parsedDur = durationHeader ? Number(durationHeader) : NaN;
  const durationSec = Number.isFinite(parsedDur) ? parsedDur : null;

  const blob = await res.blob();
  const filename = 'cliniq-ai-narrated-demo.mp4';
  const blobUrl = URL.createObjectURL(blob);

  const a = document.createElement('a');
  a.href = blobUrl;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);

  return { blobUrl, filename, bytes: blob.size, durationSec };
}


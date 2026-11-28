/**
 * Server-Side State Store for Sessions, Batches, Runs, Explanation Cache & Reviews.
 *
 * Feature Overview:
 * Acts as the structured in-memory persistence layer mirroring the BigQuery `cliniq`
 * tables (`raw_*`, `runs`, `findings`, `explanations`, `reviews`) and allow-listed
 * reviewer sessions. Recomputes live KPI metrics (`12 potential flags`, `4 high priority`,
 * `8 for review`, plus real-time Confirmed / Dismissed / Needs follow-up counts) whenever
 * a human reviewer appends a decision.
 *
 * Use Cases:
 * 1. Allow-Listed Reviewer Auth: Issuing and validating short-lived Bearer tokens stored
 *    strictly in React memory on the client (never `localStorage`).
 * 2. SHA-256 Explanation Caching: Returning cached Gemini explanations on repeat runs so
 *    identical findings are never re-billed.
 * 3. Append-Only Audit Trail: Recording human review decisions (`Confirm`, `Dismiss`,
 *    `Needs follow-up`) with reviewer email and ISO timestamp.
 */

import crypto from 'node:crypto';
import { SERVER_CONFIG } from '../config/serverConfig';
import {
  AnalysisRun,
  AuthenticatedReviewer,
  BatchDataset,
  ClinicalSeverity,
  EnrichedFinding,
  ExplanationRecord,
  ReviewDecision,
  ReviewRecord,
  RunKpis,
} from '../types/clinicalTypes';
import { logServerCall } from '../utils/serverLogger';

interface SessionEntry {
  token: string;
  reviewer: AuthenticatedReviewer;
  expiresAt: number;
}

const sessions = new Map<string, SessionEntry>();
const batches = new Map<string, BatchDataset>();
const runs = new Map<string, AnalysisRun>();
const explanationCache = new Map<string, ExplanationRecord>();
const findingToRunIndex = new Map<string, string>();

/**
 * Computes live run KPIs and category breakdown from a run's current enriched findings.
 *
 * @param findings - Current enriched findings list for an analysis run.
 * @returns Computed `RunKpis` and sorted category breakdown array.
 */
export function computeRunMetrics(findings: EnrichedFinding[]): {
  kpis: RunKpis;
  category_breakdown: Array<{ category: string; count: number }>;
} {
  let high = 0;
  let medium = 0;
  let low = 0;
  let confirmed = 0;
  let dismissed = 0;
  let needsFollowUp = 0;
  let cacheHits = 0;
  const catMap = new Map<string, number>();

  for (const f of findings) {
    if (f.severity === ClinicalSeverity.High) high += 1;
    else if (f.severity === ClinicalSeverity.Medium) medium += 1;
    else low += 1;

    if (f.status === 'confirmed') confirmed += 1;
    else if (f.status === 'dismissed') dismissed += 1;
    else if (f.status === 'needs_follow_up') needsFollowUp += 1;

    if (f.explanation?.cache_hit) cacheHits += 1;
    catMap.set(f.category, (catMap.get(f.category) ?? 0) + 1);
  }

  const reviewedCount = confirmed + dismissed + needsFollowUp;
  const category_breakdown = Array.from(catMap.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  return {
    kpis: {
      potential_flags: findings.length,
      high_priority: high,
      medium_priority: medium,
      low_priority: low,
      for_review: Math.max(0, findings.length - high),
      reviewed_count: reviewedCount,
      confirmed_count: confirmed,
      dismissed_count: dismissed,
      needs_follow_up_count: needsFollowUp,
      cache_hits: cacheHits,
    },
    category_breakdown,
  };
}

/**
 * Authenticates an email against the reviewer allow-list and issues a cryptographic
 * Bearer session token.
 *
 * @param email - Reviewer email address.
 * @returns Session token and `AuthenticatedReviewer` profile, or `null` if not allow-listed.
 */
export function createReviewerSession(
  email: string,
): { token: string; reviewer: AuthenticatedReviewer } | null {
  const normalized = email.trim().toLowerCase();
  logServerCall('storeService.createReviewerSession', { email: normalized });

  const allowed = SERVER_CONFIG.auth.allowListedEmails.includes(normalized);
  if (!allowed) {
    return null;
  }

  const displayName = normalized
    .split('@')[0]
    .split(/[._-]+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(' ');

  const role = normalized.includes('medical')
    ? 'Medical Monitor'
    : normalized.includes('qa')
      ? 'Clinical QA Lead'
      : 'Clinical Data Manager';

  const token = crypto.randomBytes(32).toString('hex');
  const reviewer: AuthenticatedReviewer = {
    email: normalized,
    display_name: displayName,
    role,
  };
  sessions.set(token, {
    token,
    reviewer,
    expiresAt: Date.now() + SERVER_CONFIG.auth.sessionTtlMs,
  });

  return { token, reviewer };
}

/**
 * Issues a server-managed Bearer session token for an already cryptographically verified
 * Firebase Auth user whose workspace access has been approved in Firestore.
 *
 * @param email - Verified Google account email address.
 * @param displayName - User display name.
 * @param roleLabel - Resolved RBAC role label (`Super Admin`, `Admin`, `Clinical Reviewer`).
 * @returns Issued Bearer session token and `AuthenticatedReviewer` profile.
 */
export function createVerifiedFirebaseSession(
  email: string,
  displayName: string,
  roleLabel: string,
): { token: string; reviewer: AuthenticatedReviewer } {
  const normalized = email.trim().toLowerCase();
  logServerCall('storeService.createVerifiedFirebaseSession', {
    email: normalized,
    roleLabel,
  });

  const token = crypto.randomBytes(32).toString('hex');
  const reviewer: AuthenticatedReviewer = {
    email: normalized,
    display_name: displayName.trim() || normalized.split('@')[0],
    role: roleLabel.trim() || 'Clinical Reviewer',
  };
  sessions.set(token, {
    token,
    reviewer,
    expiresAt: Date.now() + SERVER_CONFIG.auth.sessionTtlMs,
  });

  return { token, reviewer };
}

/**
 * Validates a Bearer session token and returns the associated reviewer profile.
 *
 * @param token - Raw Bearer token string.
 * @returns `AuthenticatedReviewer` if active and unexpired, else `null`.
 */
export function getReviewerByToken(token: string): AuthenticatedReviewer | null {
  const entry = sessions.get(token);
  if (!entry) return null;
  if (Date.now() > entry.expiresAt) {
    sessions.delete(token);
    return null;
  }
  return entry.reviewer;
}

/**
 * Invalidates an active reviewer session token.
 *
 * @param token - Bearer token to revoke.
 */
export function revokeSession(token: string): void {
  logServerCall('storeService.revokeSession', {});
  sessions.delete(token);
}

/**
 * Persists a validated batch dataset in the server staging store.
 *
 * @param batch - Parsed `BatchDataset`.
 * @returns Stored `BatchDataset`.
 */
export function saveBatch(batch: BatchDataset): BatchDataset {
  logServerCall('storeService.saveBatch', {
    batch_id: batch.batch_id,
    counts: batch.counts,
  });
  batches.set(batch.batch_id, batch);
  return batch;
}

/**
 * Retrieves a staged batch dataset by `batch_id`.
 *
 * @param batchId - Unique batch identifier.
 * @returns Matching `BatchDataset` or `undefined`.
 */
export function getBatch(batchId: string): BatchDataset | undefined {
  return batches.get(batchId);
}

/**
 * Saves an analysis run and indexes every finding ID back to its parent `run_id`.
 *
 * @param run - Completed `AnalysisRun`.
 * @returns Stored `AnalysisRun`.
 */
export function saveRun(run: AnalysisRun): AnalysisRun {
  logServerCall('storeService.saveRun', {
    run_id: run.run_id,
    findingCount: run.findings.length,
  });
  runs.set(run.run_id, run);
  for (const f of run.findings) {
    findingToRunIndex.set(f.finding_id, run.run_id);
  }
  return run;
}

/**
 * Retrieves an analysis run by ID.
 *
 * @param runId - Unique run identifier.
 * @returns Matching `AnalysisRun` or `undefined`.
 */
export function getRun(runId: string): AnalysisRun | undefined {
  return runs.get(runId);
}

/**
 * Lists all analysis runs sorted newest-first.
 *
 * @returns Array of `AnalysisRun` records.
 */
export function listRuns(): AnalysisRun[] {
  return Array.from(runs.values()).sort((a, b) =>
    b.created_at.localeCompare(a.created_at),
  );
}

/**
 * Looks up a previously cached Gemini explanation by deterministic SHA-256 `cache_key`.
 *
 * @param cacheKey - SHA-256 digest of `{rule_id, severity, subject_id, evidence}`.
 * @returns Cached `ExplanationRecord` or `undefined`.
 */
export function getCachedExplanation(
  cacheKey: string,
): ExplanationRecord | undefined {
  return explanationCache.get(cacheKey);
}

/**
 * Stores a verified Gemini explanation in the deterministic cache.
 *
 * @param record - `ExplanationRecord` keyed by `record.cache_key`.
 */
export function setCachedExplanation(record: ExplanationRecord): void {
  logServerCall('storeService.setCachedExplanation', {
    cache_key: record.cache_key.slice(0, 12),
    is_valid: record.is_valid,
  });
  explanationCache.set(record.cache_key, record);
}

/**
 * Appends a human review decision to a finding's audit trail, updates finding status,
 * and recalculates run-level KPIs.
 *
 * @param findingId - Target finding ID.
 * @param decision - Reviewer decision (`Confirm` | `Dismiss` | `Needs follow-up`).
 * @param note - Free-text clinical QA justification or follow-up note.
 * @param reviewedBy - Authenticated reviewer email.
 * @returns Updated `EnrichedFinding`, `ReviewRecord`, and recalculated `RunKpis`, or `null` if not found.
 */
export function appendFindingReview(
  findingId: string,
  decision: ReviewDecision,
  note: string,
  reviewedBy: string,
): {
  finding: EnrichedFinding;
  review: ReviewRecord;
  kpis: RunKpis;
} | null {
  logServerCall('storeService.appendFindingReview', {
    findingId,
    decision,
    reviewedBy,
  });

  const runId = findingToRunIndex.get(findingId);
  if (!runId) return null;
  const run = runs.get(runId);
  if (!run) return null;

  const finding = run.findings.find((f) => f.finding_id === findingId);
  if (!finding) return null;

  const review: ReviewRecord = {
    review_id: `REV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
    finding_id: findingId,
    decision,
    note: note.trim(),
    reviewed_by: reviewedBy,
    reviewed_at: new Date().toISOString(),
  };

  finding.reviews.unshift(review);
  finding.latest_review = review;
  finding.status =
    decision === ReviewDecision.Confirm
      ? 'confirmed'
      : decision === ReviewDecision.Dismiss
        ? 'dismissed'
        : 'needs_follow_up';

  const metrics = computeRunMetrics(run.findings);
  run.kpis = metrics.kpis;
  run.category_breakdown = metrics.category_breakdown;

  return { finding, review, kpis: run.kpis };
}

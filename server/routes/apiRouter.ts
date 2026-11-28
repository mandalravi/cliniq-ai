/**
 * Express REST API Router for ClinIQ AI Clinical Trial Quality Platform.
 *
 * Feature Overview:
 * Exposes the full backend API surface matching Sprint 1–4 of the ClinIQ AI
 * Implementation Plan:
 *   - `POST /api/auth/session` / `GET /api/auth/me` / `POST /api/auth/logout`:
 *     Allow-listed reviewer sign-in issuing server-verified Bearer tokens.
 *   - `POST /api/ingest/upload`: Validates uploaded CSVs against PII guardrails (HTTP 422)
 *     and stages validated records.
 *   - `POST /api/ingest/sample`: Stages the seeded 60-subject / 1,800-lab / 9-AE dataset.
 *   - `GET /api/ingest/sample-csv/:table`: Streams downloadable synthetic or PII-test CSVs.
 *   - `POST /api/runs`: Runs deterministic rules + statistical anomaly detectors +
 *     `gemini-decision-1` triage gating + `gemini-4-hydrogen` structured explanations +
 *     executive summary.
 *   - `GET /api/runs` & `GET /api/runs/:id`: Lists runs and returns KPIs + executive summary.
 *   - `GET /api/runs/:id/findings`: Filters findings by severity, category, subject_id, status.
 *   - `GET /api/runs/:id/subjects/:subjectId/labs`: Returns longitudinal subject lab series
 *     for interactive trajectory visualization inside the Finding Detail Drawer.
 *   - `POST /api/findings/:id/review`: Appends human-in-the-loop review decisions.
 *   - `GET /api/runs/:id/report`: Exports review-ready JSON or downloadable CSV report.
 *
 * Use Cases:
 * 1. Authenticated Clinical Workflow: Protecting ingestion, analysis, and review routes
 *    behind server-verified allow-list Bearer tokens.
 * 2. Real-Time PII & Hallucination Protection: Returning structured HTTP 422 errors on
 *    direct identifiers and surfacing real Gemini API errors cleanly to the client.
 */

import crypto from 'node:crypto';
import express, { NextFunction, Request, Response } from 'express';
import { SERVER_CONFIG } from '../config/serverConfig';
import {
  AnalysisRun,
  AuthenticatedReviewer,
  ClinicalSeverity,
  ReviewDecision,
} from '../types/clinicalTypes';
import { runAnomalyDetectors } from '../services/anomalyService';
import {
  explainAllFindings,
  generateExecutiveSummary,
} from '../services/explainService';
import {
  ingestUploadedCsvs,
  PiiGuardrailError,
} from '../services/ingestService';
import {
  buildRunCsvReport,
  buildRunJsonReport,
} from '../services/reportService';
import { runDeterministicRules } from '../services/rulesService';
import { verifyFirebaseIdToken } from '../services/firebaseTokenVerifier';
import {
  appendFindingReview,
  computeRunMetrics,
  createReviewerSession,
  createVerifiedFirebaseSession,
  getBatch,
  getReviewerByToken,
  getRun,
  listRuns,
  revokeSession,
  saveBatch,
  saveRun,
} from '../services/storeService';
import {
  buildDesktopPackageZip,
  getDesktopPackageManifest,
} from '../services/desktopPackageService';
import {
  generateNarratedDemoVideoMp4,
  getBaseDemoVideoPath,
} from '../services/demoVideoService';
import {
  buildSampleCsv,
  generateSyntheticDataset,
} from '../services/syntheticDataService';
import { logServerCall } from '../utils/serverLogger';

interface AuthenticatedRequest extends Request {
  reviewer?: AuthenticatedReviewer;
  authToken?: string;
}

const SEVERITY_ORDER: Record<ClinicalSeverity, number> = {
  [ClinicalSeverity.High]: 0,
  [ClinicalSeverity.Medium]: 1,
  [ClinicalSeverity.Low]: 2,
};

/**
 * Extracts a Bearer token from the HTTP Authorization header.
 *
 * @param req - Express request.
 * @returns Token string or `null`.
 */
function extractBearerToken(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) {
    return null;
  }
  return header.slice('Bearer '.length).trim() || null;
}

/**
 * Middleware enforcing a valid server-verified reviewer Bearer session on protected routes.
 *
 * @param req - Incoming Express request.
 * @param res - Outgoing Express response.
 * @param next - Next middleware callback.
 */
function requireReviewerAuth(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction,
): void {
  const token = extractBearerToken(req);
  if (!token) {
    res.status(401).json({
      error: 'Authentication required. Please sign in with an allow-listed reviewer email.',
    });
    return;
  }
  const reviewer = getReviewerByToken(token);
  if (!reviewer) {
    res.status(401).json({
      error: 'Session expired or invalid. Please sign in again.',
    });
    return;
  }
  req.reviewer = reviewer;
  req.authToken = token;
  next();
}

/**
 * Builds and returns the configured Express router for `/api/*`.
 *
 * @returns Configured Express Router.
 */
export function createApiRouter(): express.Router {
  const router = express.Router();

  // --- Auth Routes ---

  router.get('/auth/allowlist-hint', (_req: Request, res: Response) => {
    logServerCall('api.auth.allowlistHint', {});
    res.json({
      concept_notice: SERVER_CONFIG.guardrails.conceptNotice,
      allow_listed_emails: SERVER_CONFIG.auth.allowListedEmails,
    });
  });

  router.post('/auth/session', (req: Request, res: Response) => {
    const email = typeof req.body?.email === 'string' ? req.body.email.trim() : '';
    logServerCall('api.auth.session', { email });

    if (!email || !email.includes('@')) {
      res.status(400).json({ error: 'Please enter a valid reviewer email address.' });
      return;
    }

    const session = createReviewerSession(email);
    if (!session) {
      res.status(403).json({
        error: `Access denied: "${email}" is not on the ClinIQ AI prototype reviewer allow-list. Use an authorized clinical QA email (for example, super.admin@cliniq.trial or qa.lead@cliniq.trial).`,
      });
      return;
    }

    res.json({
      token: session.token,
      reviewer: session.reviewer,
    });
  });

  router.post('/auth/firebase-session', async (req: Request, res: Response) => {
    const idToken =
      typeof req.body?.idToken === 'string' ? req.body.idToken.trim() : '';
    const roleLabel =
      typeof req.body?.roleLabel === 'string'
        ? req.body.roleLabel.trim().slice(0, 60)
        : 'Clinical Reviewer';

    logServerCall('api.auth.firebaseSession', {
      tokenLength: idToken.length,
      roleLabel,
    });

    if (!idToken) {
      res.status(400).json({ error: 'Missing Firebase ID token.' });
      return;
    }

    try {
      const verified = await verifyFirebaseIdToken(idToken);
      const session = createVerifiedFirebaseSession(
        verified.email,
        verified.name,
        roleLabel,
      );
      res.json({
        token: session.token,
        reviewer: session.reviewer,
      });
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Firebase ID token verification failed.';
      res.status(401).json({ error: message });
    }
  });

  router.get('/auth/me', requireReviewerAuth, (req: AuthenticatedRequest, res: Response) => {
    logServerCall('api.auth.me', { email: req.reviewer?.email });
    res.json({ reviewer: req.reviewer });
  });

  router.post('/auth/logout', requireReviewerAuth, (req: AuthenticatedRequest, res: Response) => {
    logServerCall('api.auth.logout', { email: req.reviewer?.email });
    if (req.authToken) {
      revokeSession(req.authToken);
    }
    res.json({ ok: true });
  });

  // --- Sample CSV Downloads (Auth Required) ---

  router.get(
    '/ingest/sample-csv/:table',
    requireReviewerAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const table = req.params.table;
      logServerCall('api.ingest.sampleCsv', { table, reviewer: req.reviewer?.email });
      if (
        table !== 'subjects' &&
        table !== 'labs' &&
        table !== 'adverse_events' &&
        table !== 'pii_test'
      ) {
        res.status(400).json({ error: 'Unsupported sample CSV table requested.' });
        return;
      }
      const file = buildSampleCsv(table);
      res.setHeader('Content-Type', 'text/csv; charset=utf-8');
      res.setHeader('Content-Disposition', `attachment; filename="${file.filename}"`);
      res.send(file.content);
    },
  );

  // --- Ingestion Routes ---

  router.post(
    '/ingest/upload',
    requireReviewerAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const subjectsCsv =
        typeof req.body?.subjectsCsv === 'string' ? req.body.subjectsCsv : '';
      const labsCsv = typeof req.body?.labsCsv === 'string' ? req.body.labsCsv : '';
      const adverseEventsCsv =
        typeof req.body?.adverseEventsCsv === 'string' ? req.body.adverseEventsCsv : '';
      const sourceLabel =
        typeof req.body?.sourceLabel === 'string' && req.body.sourceLabel.trim()
          ? req.body.sourceLabel.trim().slice(0, 120)
          : 'Uploaded CSV Batch';

      logServerCall('api.ingest.upload', {
        sourceLabel,
        reviewer: req.reviewer?.email,
      });

      try {
        const parsed = ingestUploadedCsvs({
          subjectsCsv,
          labsCsv,
          adverseEventsCsv,
        });

        const batchId = `BATCH-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
        const batch = saveBatch({
          batch_id: batchId,
          source_label: sourceLabel,
          uploaded_at: new Date().toISOString(),
          uploaded_by: req.reviewer!.email,
          subjects: parsed.subjects,
          labs: parsed.labs,
          adverse_events: parsed.adverse_events,
          counts: {
            subjects: parsed.subjects.length,
            labs: parsed.labs.length,
            adverse_events: parsed.adverse_events.length,
          },
        });

        res.status(201).json({
          batch_id: batch.batch_id,
          source_label: batch.source_label,
          counts: batch.counts,
          uploaded_at: batch.uploaded_at,
        });
      } catch (err: unknown) {
        if (err instanceof PiiGuardrailError) {
          res.status(422).json({
            error: err.message,
            code: 'PII_GUARDRAIL_BLOCKED',
            violations: err.violations,
          });
          return;
        }
        const message = err instanceof Error ? err.message : 'Failed to parse uploaded CSVs.';
        res.status(400).json({ error: message });
      }
    },
  );

  router.post(
    '/ingest/sample',
    requireReviewerAuth,
    (req: AuthenticatedRequest, res: Response) => {
      logServerCall('api.ingest.sample', { reviewer: req.reviewer?.email });
      const dataset = generateSyntheticDataset();
      const batchId = `BATCH-SAMPLE-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
      const batch = saveBatch({
        batch_id: batchId,
        source_label: 'Synthetic Clinical Trial Benchmark (60 Subjects)',
        uploaded_at: new Date().toISOString(),
        uploaded_by: req.reviewer!.email,
        subjects: dataset.subjects,
        labs: dataset.labs,
        adverse_events: dataset.adverse_events,
        counts: {
          subjects: dataset.subjects.length,
          labs: dataset.labs.length,
          adverse_events: dataset.adverse_events.length,
        },
      });

      res.status(201).json({
        batch_id: batch.batch_id,
        source_label: batch.source_label,
        counts: batch.counts,
        uploaded_at: batch.uploaded_at,
      });
    },
  );

  // --- Analysis Run Routes ---

  router.post(
    '/runs',
    requireReviewerAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      const batchId = typeof req.body?.batch_id === 'string' ? req.body.batch_id.trim() : '';
      logServerCall('api.runs.create', {
        batchId,
        reviewer: req.reviewer?.email,
      });

      const batch = getBatch(batchId);
      if (!batch) {
        res.status(404).json({ error: `Batch "${batchId}" was not found.` });
        return;
      }

      const runId = `RUN-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;

      try {
        // Sprint 2: Deterministic Rules + Statistical & Cross-Signal Anomalies
        const deterministicFindings = runDeterministicRules(
          runId,
          batch.subjects,
          batch.labs,
          batch.adverse_events,
        );
        const anomalyFindings = runAnomalyDetectors(
          runId,
          batch.labs,
          batch.adverse_events,
        );

        const rawFindings = [...deterministicFindings, ...anomalyFindings].sort(
          (a, b) =>
            SEVERITY_ORDER[a.severity] - SEVERITY_ORDER[b.severity] ||
            a.subject_id.localeCompare(b.subject_id),
        );

        // Sprint 3: gemini-decision-1 gating + gemini-4-hydrogen grounded explanations + cache
        const enrichedFindings = await explainAllFindings(rawFindings);
        const { kpis, category_breakdown } = computeRunMetrics(enrichedFindings);

        // Executive run summary via gemini-4-hydrogen
        const executiveSummary = await generateExecutiveSummary(
          runId,
          kpis,
          category_breakdown,
          enrichedFindings,
        );

        const run: AnalysisRun = saveRun({
          run_id: runId,
          batch_id: batch.batch_id,
          source_label: batch.source_label,
          status: 'completed',
          created_at: new Date().toISOString(),
          created_by: req.reviewer!.email,
          dataset_counts: batch.counts,
          kpis,
          category_breakdown,
          executive_summary: executiveSummary,
          findings: enrichedFindings,
        });

        res.status(201).json(run);
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unexpected error during Gemini 4 analysis run.';
        const statusCode = /API_KEY|PERMISSION_DENIED/i.test(message)
          ? 503
          : /429|RESOURCE_EXHAUSTED/i.test(message)
            ? 429
            : 500;
        res.status(statusCode).json({
          error: message,
          code: 'ANALYSIS_RUN_FAILED',
        });
      }
    },
  );

  router.get('/runs', requireReviewerAuth, (_req: AuthenticatedRequest, res: Response) => {
    logServerCall('api.runs.list', {});
    const summaries = listRuns().map((r) => ({
      run_id: r.run_id,
      batch_id: r.batch_id,
      source_label: r.source_label,
      status: r.status,
      created_at: r.created_at,
      dataset_counts: r.dataset_counts,
      kpis: r.kpis,
    }));
    res.json({ runs: summaries });
  });

  router.get('/runs/:id', requireReviewerAuth, (req: AuthenticatedRequest, res: Response) => {
    const runId = String(req.params.id);
    logServerCall('api.runs.get', { runId });
    const run = getRun(runId);
    if (!run) {
      res.status(404).json({ error: `Run "${runId}" not found.` });
      return;
    }
    res.json(run);
  });

  router.get(
    '/runs/:id/findings',
    requireReviewerAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const runId = String(req.params.id);
      const severity = typeof req.query.severity === 'string' ? req.query.severity : '';
      const category = typeof req.query.category === 'string' ? req.query.category : '';
      const subjectId = typeof req.query.subject_id === 'string' ? req.query.subject_id : '';

      logServerCall('api.runs.findings', { runId, severity, category, subjectId });

      const run = getRun(runId);
      if (!run) {
        res.status(404).json({ error: `Run "${runId}" not found.` });
        return;
      }

      const filtered = run.findings.filter((f) => {
        if (severity && f.severity.toLowerCase() !== severity.toLowerCase()) return false;
        if (category && f.category.toLowerCase() !== category.toLowerCase()) return false;
        if (
          subjectId &&
          !f.subject_id.toLowerCase().includes(subjectId.toLowerCase())
        ) {
          return false;
        }
        return true;
      });

      res.json({ run_id: runId, count: filtered.length, findings: filtered });
    },
  );

  router.get(
    '/runs/:id/subjects/:subjectId/labs',
    requireReviewerAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const runId = String(req.params.id);
      const subjectId = String(req.params.subjectId);
      logServerCall('api.runs.subjectLabs', { runId, subjectId });

      const run = getRun(runId);
      if (!run) {
        res.status(404).json({ error: `Run "${runId}" not found.` });
        return;
      }
      const batch = getBatch(run.batch_id);
      if (!batch) {
        res.status(404).json({ error: 'Underlying batch records unavailable.' });
        return;
      }

      const subject = batch.subjects.find((s) => s.subject_id === subjectId) ?? null;
      const labs = batch.labs
        .filter((l) => l.subject_id === subjectId)
        .sort((a, b) => a.visit_week - b.visit_week || a.test_name.localeCompare(b.test_name));
      const adverse_events = batch.adverse_events.filter(
        (ae) => ae.subject_id === subjectId,
      );

      res.json({ subject, labs, adverse_events });
    },
  );

  // --- Human-in-the-Loop Review Route ---

  router.post(
    '/findings/:id/review',
    requireReviewerAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const findingId = String(req.params.id);
      const decisionRaw = typeof req.body?.decision === 'string' ? req.body.decision : '';
      const note = typeof req.body?.note === 'string' ? req.body.note.slice(0, 2000) : '';

      logServerCall('api.findings.review', {
        findingId,
        decision: decisionRaw,
        reviewer: req.reviewer?.email,
      });

      const validDecisions = new Set<string>([
        ReviewDecision.Confirm,
        ReviewDecision.Dismiss,
        ReviewDecision.NeedsFollowUp,
      ]);

      if (!validDecisions.has(decisionRaw)) {
        res.status(400).json({
          error: 'Decision must be one of: Confirm, Dismiss, Needs follow-up.',
        });
        return;
      }

      const updated = appendFindingReview(
        findingId,
        decisionRaw as ReviewDecision,
        note,
        req.reviewer!.email,
      );

      if (!updated) {
        res.status(404).json({ error: `Finding "${findingId}" not found.` });
        return;
      }

      res.status(201).json(updated);
    },
  );

  // --- Report Export Route ---

  router.get(
    '/runs/:id/report',
    requireReviewerAuth,
    (req: AuthenticatedRequest, res: Response) => {
      const runId = String(req.params.id);
      const format = typeof req.query.format === 'string' ? req.query.format : 'json';
      logServerCall('api.runs.report', { runId, format });

      const run = getRun(runId);
      if (!run) {
        res.status(404).json({ error: `Run "${runId}" not found.` });
        return;
      }

      if (format === 'csv') {
        const csv = buildRunCsvReport(run);
        res.setHeader('Content-Type', 'text/csv; charset=utf-8');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="cliniq_review_report_${run.run_id}.csv"`,
        );
        res.send(csv);
        return;
      }

      res.json(buildRunJsonReport(run));
    },
  );

  // --- Local Desktop Runnable Package (.zip) Routes ---

  router.get(
    '/package/manifest',
    requireReviewerAuth,
    (req: AuthenticatedRequest, res: Response) => {
      logServerCall('api.package.manifest', { reviewer: req.reviewer?.email });
      res.json(getDesktopPackageManifest());
    },
  );

  router.get(
    '/package/download-zip',
    requireReviewerAuth,
    (req: AuthenticatedRequest, res: Response) => {
      logServerCall('api.package.downloadZip', { reviewer: req.reviewer?.email });
      try {
        const archive = buildDesktopPackageZip();
        res.setHeader('Content-Type', 'application/zip');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${archive.filename}"`,
        );
        res.setHeader('Content-Length', String(archive.buffer.length));
        res.setHeader('Cache-Control', 'no-store');
        res.setHeader('X-Package-File-Count', String(archive.fileCount));
        res.send(archive.buffer);
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to package local desktop .zip archive.';
        res.status(500).json({ error: message });
      }
    },
  );

  router.get('/package/github-zip', (_req: Request, res: Response) => {
    logServerCall('api.package.githubZip', {});
    try {
      const archive = buildDesktopPackageZip({
        rootFolder: 'cliniq-ai',
        filename: 'cliniq-ai-github-repo.zip',
        sanitizeCredentials: true,
      });
      res.setHeader('Content-Type', 'application/zip');
      res.setHeader(
        'Content-Disposition',
        `attachment; filename="${archive.filename}"`,
      );
      res.setHeader('Content-Length', String(archive.buffer.length));
      res.setHeader('Cache-Control', 'no-store');
      res.setHeader('X-Package-File-Count', String(archive.fileCount));
      res.send(archive.buffer);
    } catch (err: unknown) {
      const message =
        err instanceof Error
          ? err.message
          : 'Unable to build GitHub-ready .zip archive.';
      res.status(500).json({ error: message });
    }
  });

  // --- Product Demo Video & Gemini TTS Narrated Export Routes ---

  router.get(
    '/package/demo-video',
    requireReviewerAuth,
    (req: AuthenticatedRequest, res: Response) => {
      logServerCall('api.package.demoVideo', { reviewer: req.reviewer?.email });
      try {
        const videoPath = getBaseDemoVideoPath();
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader(
          'Content-Disposition',
          'attachment; filename="cliniq-ai-demo.mp4"',
        );
        res.setHeader('Cache-Control', 'no-store');
        res.sendFile(videoPath);
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to locate product demo MP4.';
        res.status(404).json({ error: message });
      }
    },
  );

  router.post(
    '/package/generate-narrated-video',
    requireReviewerAuth,
    async (req: AuthenticatedRequest, res: Response) => {
      logServerCall('api.package.generateNarratedVideo', {
        reviewer: req.reviewer?.email,
      });
      try {
        const video = await generateNarratedDemoVideoMp4();
        res.setHeader('Content-Type', 'video/mp4');
        res.setHeader(
          'Content-Disposition',
          `attachment; filename="${video.filename}"`,
        );
        res.setHeader('Content-Length', String(video.buffer.length));
        res.setHeader(
          'X-Video-Duration-Sec',
          String(video.totalDurationSec),
        );
        res.setHeader('X-Video-Scene-Count', String(video.sceneCount));
        res.setHeader('Cache-Control', 'no-store');
        res.send(video.buffer);
      } catch (err: unknown) {
        const message =
          err instanceof Error
            ? err.message
            : 'Unable to synthesize Gemini TTS narrated demo video.';
        const statusCode = /API_KEY|PERMISSION_DENIED/i.test(message)
          ? 503
          : /429|RESOURCE_EXHAUSTED/i.test(message)
            ? 429
            : 500;
        res.status(statusCode).json({
          error: message,
          code: 'DEMO_VIDEO_GENERATION_FAILED',
        });
      }
    },
  );

  return router;
}

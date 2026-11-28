/**
 * System Architecture, BigQuery Schema, FastAPI Routes, and Frontend Screen Specifications.
 *
 * Feature Overview:
 * Encodes all architectural components from Sections 1, 2, 3, and 4 of the ClinIQ AI
 * Implementation Plan into structured TypeScript tables. This covers the 6-stage
 * end-to-end data pipeline, all 7 BigQuery tables + 3 reporting views, all 5 core
 * FastAPI endpoints, the 6 frontend review screens, and the mandatory Gemini 4 API
 * engineering rules.
 *
 * Use Cases:
 * 1. Interactive Pipeline Explorer: Drives `ArchitectureView.tsx`, allowing engineers to
 *    inspect each pipeline stage and jump straight to its implementing files.
 * 2. Infrastructure & API Reference: Populates `InfraAndApiView.tsx` with BigQuery DDL
 *    inventories, HTTP contracts, and frontend screen inventories.
 * 3. Markdown Documentation Export: Supplies authoritative tables for `PROJECT_STRUCTURE.md`.
 */

import {
  ApiEndpointSpec,
  ArchitectureStage,
  BigQueryResource,
  FrontendScreenSpec,
} from '../types/projectDocs';

/**
 * Six-stage end-to-end ClinIQ AI architecture pipeline from CSV upload to Human Review.
 */
export const ARCHITECTURE_STAGES: ArchitectureStage[] = [
  {
    id: 'stage-upload',
    stepNumber: '01',
    title: 'CSV Upload & PII Guardrail',
    component: 'React / Firebase Hosting + FastAPI Ingest',
    runtime: 'Firebase Hosting -> Cloud Run',
    description:
      'Clinical QA reviewers upload subjects.csv, labs.csv, and adverse_events.csv (or load the seeded sample dataset). Before persistence, ingest.py inspects headers and rejects forbidden direct identifiers with HTTP 422.',
    guardrails: [
      'Blocks columns: name, dob, phone, email, address, ssn, mrn (HTTP 422)',
      'Persistent prototype banner on every frontend route',
      'Allow-listed Firebase Google Sign-In',
    ],
    relatedPaths: [
      'frontend/src/pages/LoginPage.tsx',
      'frontend/src/pages/UploadPage.tsx',
      'backend/app/routers/ingest.py',
      'backend/app/services/ingest.py',
    ],
  },
  {
    id: 'stage-staging',
    stepNumber: '02',
    title: 'GCS Staging & BigQuery Ingestion',
    component: 'Cloud Storage + BigQuery `cliniq` Dataset',
    runtime: 'gs://<PROJECT_ID>-cliniq-staging & BigQuery',
    description:
      'Validated raw CSV files are staged under raw/{batch_id}/ in GCS with a 30-day lifecycle policy and parsed into partitioned/clustered BigQuery raw tables.',
    guardrails: [
      '30-day GCS lifecycle auto-expiration on staging bucket',
      'Partitioned & clustered raw_subjects, raw_labs, raw_adverse_events tables',
    ],
    relatedPaths: [
      'infra/setup.sh',
      'infra/schema.sql',
      'backend/app/services/ingest.py',
      'data/generate_synthetic.py',
    ],
  },
  {
    id: 'stage-detection',
    stepNumber: '03',
    title: 'Deterministic Rules & Statistical Anomaly Detection',
    component: 'rules.py + anomaly.py',
    runtime: 'Cloud Run Python Service -> BigQuery `findings`',
    description:
      'Executes 8 deterministic protocol integrity rules and 3 statistical/cross-signal detectors (Modified Z-Score/IQR, consecutive rising trends, cross-signal hepatic correlation) to emit structured FindingRecord objects.',
    guardrails: [
      '100% deterministic recall against 12 planted ground-truth flags',
      'Machine-readable evidence array: {field, value, expected, source_row}',
    ],
    relatedPaths: [
      'backend/app/services/rules.py',
      'backend/app/services/anomaly.py',
      'backend/tests/test_detection.py',
      'data/sample/ground_truth.csv',
    ],
  },
  {
    id: 'stage-gating',
    stepNumber: '04',
    title: 'Fast Triage Gating & BigQuery Cache',
    component: 'gemini-decision-1 (v1beta) + cliniq.explanations',
    runtime: 'Gemini Decisions API (v1beta) + BigQuery',
    description:
      'Checks `cliniq.explanations` via a deterministic SHA-256 cache_key of {rule_id, severity, evidence} to avoid re-billing tokens. Uncached findings are triage-gated in 150–250 ms using gemini-decision-1 with zero output tokens.',
    guardrails: [
      'Deterministic SHA-256 cache lookup before calling Gemini models',
      'v1beta client strictly scoped to gemini-decision-1 and Managed Agents',
    ],
    relatedPaths: [
      'backend/app/config.py',
      'backend/app/services/explain.py',
      'backend/tests/test_explain.py',
    ],
  },
  {
    id: 'stage-explain',
    stepNumber: '05',
    title: 'Gemini 4 Structured Explanation & Citation Validator',
    component: 'gemini-4-hydrogen / gemini-4-neon (v1)',
    runtime: 'Gemini 4 API (v1) + Grounding Validator',
    description:
      'Produces schema-enforced JSON explanations and executive run summaries using versioned prompt templates. A strict citation validator verifies every cited number and field against finding.evidence, rejecting hallucinations.',
    guardrails: [
      'No custom temperature, top_p, top_k, or legacy thinking_budget parameters',
      'No minimal thinking level on gemini-4-neon / gemini-4-hydrogen',
      'Hallucination fallback: "Explanation unavailable — automated output failed evidence grounding check."',
    ],
    relatedPaths: [
      'prompts/explain_finding.md',
      'prompts/summarise_report.md',
      'backend/app/services/explain.py',
      'backend/tests/test_explain.py',
    ],
  },
  {
    id: 'stage-review',
    stepNumber: '06',
    title: 'Human-in-the-Loop Review & Report Export',
    component: 'Dashboard, Detail Drawer & BigQuery `reviews`',
    runtime: 'React Frontend + FastAPI Routers -> BigQuery',
    description:
      'Reviewers inspect KPI cards, filter findings, examine raw evidence rows beside AI explanations, log Confirm / Dismiss / Needs follow-up decisions with notes into `cliniq.reviews`, and export review-ready CSV/JSON reports.',
    guardrails: [
      'AI transparency label on every explanation card: "AI-generated - verify with a domain expert"',
      'Append-only human review audit trail (`reviewed_by`, `reviewed_at`, `decision`, `note`)',
    ],
    relatedPaths: [
      'backend/app/routers/runs.py',
      'backend/app/routers/reviews.py',
      'frontend/src/pages/DashboardPage.tsx',
      'frontend/src/pages/FindingsTablePage.tsx',
      'frontend/src/pages/FindingDetailDrawer.tsx',
      'frontend/src/pages/ReviewReportPage.tsx',
    ],
  },
];

/**
 * Inventory of all 7 BigQuery tables and 3 reporting views in the `cliniq` dataset.
 */
export const BIGQUERY_RESOURCES: BigQueryResource[] = [
  {
    name: 'cliniq.raw_subjects',
    kind: 'Table',
    sprint: 1,
    partitionCluster: 'Partitioned by ingest date · Clustered by batch_id, subject_id',
    purpose: 'Stores de-identified subject enrolment records uploaded via subjects.csv (60 sample rows).',
    keyColumns: ['batch_id', 'subject_id', 'enrol_date', 'site_id', 'arm'],
  },
  {
    name: 'cliniq.raw_labs',
    kind: 'Table',
    sprint: 1,
    partitionCluster: 'Partitioned by ingest date · Clustered by batch_id, subject_id, test_name',
    purpose: 'Stores longitudinal laboratory measurements across scheduled Weeks 0, 2, 4, 8, 12 (1,800 sample rows).',
    keyColumns: ['batch_id', 'subject_id', 'visit_week', 'test_name', 'value', 'unit', 'source_row'],
  },
  {
    name: 'cliniq.raw_adverse_events',
    kind: 'Table',
    sprint: 1,
    partitionCluster: 'Partitioned by ingest date · Clustered by batch_id, subject_id',
    purpose: 'Stores adverse event timelines, seriousness flags, severity ratings, and drug relatedness (9 sample rows).',
    keyColumns: ['batch_id', 'subject_id', 'ae_term', 'start_date', 'end_date', 'serious', 'severity', 'related'],
  },
  {
    name: 'cliniq.runs',
    kind: 'Table',
    sprint: 3,
    partitionCluster: 'Partitioned by created_at · Clustered by run_id, batch_id',
    purpose: 'Tracks analysis run lifecycle, KPI counts (12 flags, 4 high, 8 for review), and Gemini executive summary.',
    keyColumns: ['run_id', 'batch_id', 'status', 'total_flags', 'high_priority_count', 'executive_summary', 'created_at'],
  },
  {
    name: 'cliniq.findings',
    kind: 'Table',
    sprint: 2,
    partitionCluster: 'Partitioned by created_at · Clustered by run_id, severity, subject_id',
    purpose: 'Persists machine-readable FindingRecord entries emitted by rules.py and anomaly.py.',
    keyColumns: ['finding_id', 'run_id', 'subject_id', 'category', 'rule_id', 'severity', 'evidence', 'detection_method', 'score', 'status'],
  },
  {
    name: 'cliniq.explanations',
    kind: 'Table',
    sprint: 3,
    partitionCluster: 'Partitioned by created_at · Clustered by cache_key, finding_id',
    purpose: 'Caches grounded Gemini 4 JSON explanations keyed by deterministic SHA-256 hash of {rule_id, severity, evidence}.',
    keyColumns: ['cache_key', 'finding_id', 'model_id', 'triage_score', 'explanation_json', 'is_valid', 'created_at'],
  },
  {
    name: 'cliniq.reviews',
    kind: 'Table',
    sprint: 3,
    partitionCluster: 'Partitioned by reviewed_at · Clustered by finding_id, decision',
    purpose: 'Append-only human-in-the-loop review audit log capturing clinical QA decisions and notes.',
    keyColumns: ['review_id', 'finding_id', 'decision', 'note', 'reviewed_by', 'reviewed_at'],
  },
  {
    name: 'cliniq.v_findings_by_severity',
    kind: 'View',
    sprint: 1,
    partitionCluster: 'Reporting view over cliniq.findings',
    purpose: 'Aggregates finding counts grouped by run_id and severity (High, Medium, Low) for Dashboard KPIs.',
    keyColumns: ['run_id', 'severity', 'finding_count'],
  },
  {
    name: 'cliniq.v_findings_by_category',
    kind: 'View',
    sprint: 1,
    partitionCluster: 'Reporting view over cliniq.findings',
    purpose: 'Aggregates finding distributions across clinical quality categories for Dashboard breakdown charts.',
    keyColumns: ['run_id', 'category', 'finding_count'],
  },
  {
    name: 'cliniq.v_open_high_priority',
    kind: 'View',
    sprint: 1,
    partitionCluster: 'Reporting view joining findings + reviews',
    purpose: 'Surfaces unresolved High-severity findings awaiting immediate human review.',
    keyColumns: ['run_id', 'finding_id', 'subject_id', 'rule_id', 'status'],
  },
];

/**
 * Core FastAPI REST API endpoints defined in Sprint 3 (`backend/app/routers/`).
 */
export const API_ENDPOINTS: ApiEndpointSpec[] = [
  {
    method: 'POST',
    path: '/api/runs',
    routerFile: 'backend/app/routers/runs.py',
    summary: 'Triggers deterministic + statistical detection and Gemini 4 explanation for a staged batch_id, stores summary in cliniq.runs, and returns run_id.',
    requestPayload: '{ "batch_id": "string" }',
    responsePayload: '{ "run_id": "string", "status": "completed", "total_flags": 12 }',
  },
  {
    method: 'GET',
    path: '/api/runs/{id}',
    routerFile: 'backend/app/routers/runs.py',
    summary: 'Returns run status, KPI metrics (12 potential flags, 4 high priority, 8 for review), severity/category summaries, and Gemini executive summary.',
    requestPayload: 'Path param: id (run_id)',
    responsePayload: '{ "run_id", "status", "kpis": { "potential_flags": 12, "high_priority": 4, "for_review": 8 }, "executive_summary" }',
  },
  {
    method: 'GET',
    path: '/api/runs/{id}/findings',
    routerFile: 'backend/app/routers/runs.py',
    summary: 'Lists finding records with attached cached Gemini explanations; supports filtering by severity, category, and subject_id.',
    requestPayload: 'Query params: ?severity=High&category=...&subject_id=PT-1048',
    responsePayload: 'Array<FindingRecord & { explanation: ExplanationPayload, latest_review?: ReviewRecord }>',
  },
  {
    method: 'POST',
    path: '/api/findings/{id}/review',
    routerFile: 'backend/app/routers/reviews.py',
    summary: 'Appends a human reviewer decision (Confirm / Dismiss / Needs follow-up) and audit note into cliniq.reviews.',
    requestPayload: '{ "decision": "Confirm | Dismiss | Needs follow-up", "note": "string" }',
    responsePayload: '{ "finding_id", "decision", "note", "reviewed_by", "reviewed_at" }',
  },
  {
    method: 'GET',
    path: '/api/runs/{id}/report',
    routerFile: 'backend/app/routers/runs.py',
    summary: 'Generates a review-ready JSON summary or downloadable CSV report (?format=csv) containing all findings, AI explanations, and human decisions.',
    requestPayload: 'Query param: ?format=json|csv',
    responsePayload: 'JSON review manifest or text/csv file download',
  },
];

/**
 * Six core React frontend screens defined in Sprint 4 (`frontend/src/pages/`).
 */
export const FRONTEND_SCREENS: FrontendScreenSpec[] = [
  {
    order: 1,
    name: 'Login',
    filePath: 'frontend/src/pages/LoginPage.tsx',
    purpose: 'Firebase Google Sign-In authentication with explicit allow-list verification and error feedback.',
    keyElements: ['Google Sign-In button', 'Allow-list denial alert', 'Persistent concept prototype banner'],
  },
  {
    order: 2,
    name: 'Upload',
    filePath: 'frontend/src/pages/UploadPage.tsx',
    purpose: 'CSV ingestion workflow for subjects.csv, labs.csv, and adverse_events.csv with PII rejection feedback.',
    keyElements: [
      '3 drag-and-drop CSV zones',
      'One-click "Use sample dataset" button',
      'HTTP 422 PII rejection alert banner',
    ],
  },
  {
    order: 3,
    name: 'Dashboard',
    filePath: 'frontend/src/pages/DashboardPage.tsx',
    purpose: 'Executive clinical trial data quality overview with KPI counts, charts, and Gemini summary.',
    keyElements: [
      'KPI cards: 12 Potential flags | 4 High priority | 8 For review',
      'Severity & category breakdown charts',
      'Gemini executive summary card with AI transparency label',
    ],
  },
  {
    order: 4,
    name: 'Findings Table',
    filePath: 'frontend/src/pages/FindingsTablePage.tsx',
    purpose: 'Sortable and filterable operational triage queue of every flagged data quality or cross-signal issue.',
    keyElements: [
      'Filters by Severity, Category, Subject ID',
      'Columns: Severity, Subject ID, Category, Machine Evidence, Gemini Plain-English Summary, Suggested Next Check',
    ],
  },
  {
    order: 5,
    name: 'Finding Detail Drawer',
    filePath: 'frontend/src/pages/FindingDetailDrawer.tsx',
    purpose: 'Slide-over inspection and human-in-the-loop review panel for an individual finding (e.g., PT-1048).',
    keyElements: [
      'Raw source row evidence table',
      'Full Gemini explanation, confidence level, assumptions/limits & AI transparency label',
      'Human review form: Confirm / Dismiss / Needs follow-up + free-text note + audit trail',
    ],
  },
  {
    order: 6,
    name: 'Review Report',
    filePath: 'frontend/src/pages/ReviewReportPage.tsx',
    purpose: 'Printable summary report and one-click CSV export for downstream clinical operations review.',
    keyElements: ['Printable review summary view', 'One-click CSV export (`GET /api/runs/{id}/report?format=csv`)'],
  },
];

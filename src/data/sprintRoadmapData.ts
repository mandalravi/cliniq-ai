/**
 * 4-Sprint Build Plan, Hackathon Guardrails, and Live Judging Demo Script.
 *
 * Feature Overview:
 * Structures Sections 2 and 3 of `IMPLEMENTATION_PLAN_a8cbf8ba.md` into interactive
 * sprint cards, copyable CLI commands, verification checklists, account/security
 * guardrails, and the < 3-minute live judging demo flow.
 *
 * Use Cases:
 * 1. Sprint Execution Tracking: Renders the step-by-step build sequence in
 *    `SprintRoadmapView.tsx` with persistent localStorage checklist tracking.
 * 2. Onboarding & Compliance: Highlights pre-sprint hackathon constraints (24-hour
 *    account wipe, zero secret exposure, fair-use quota) and Gemini 4 API rules.
 * 3. Demo Rehearsal: Provides the exact 4-step judging flow centered on `PT-1048`.
 */

import { SprintPlan } from '../types/projectDocs';

/**
 * Pre-sprint hackathon operational & security checklist items.
 */
export const HACKATHON_GUARDRAILS = [
  {
    title: 'Isolated Browser & AI Studio Setup',
    points: [
      'Use a dedicated browser profile logged into https://ai.studio with temporary hackathon credentials.',
      'Import assigned hackathon project at https://aistudio.google.com/api-keys and copy your Tier 3 API key.',
      'Record PROJECT_ID from https://aistudio.google.com/projects and monitor spend caps at https://aistudio.google.com/spend to avoid HTTP 429 throttling.',
    ],
  },
  {
    title: 'Account Lifecycle & Security Guardrails',
    points: [
      '24-Hour Wipe: Temporary accounts and cloud resources are deleted the day after the hackathon — push code to personal Git and export artifacts beforehand.',
      'Zero Secret Exposure: Never commit API keys or .env files to GitHub; automated scanners revoke leaked keys immediately.',
      'Fair-Use Quota: Do not run automated high-volume load tests.',
    ],
  },
] as const;

/**
 * Complete 4-sprint roadmap parsed from `IMPLEMENTATION_PLAN_a8cbf8ba.md`.
 */
export const SPRINT_PLANS: SprintPlan[] = [
  {
    sprint: 1,
    title: 'Foundation, Synthetic Data & Ingest Pipeline',
    goal: 'Establish repository structure, provision GCP/BigQuery/GCS, generate seeded synthetic trial data with 12 planted ground-truth flags, and enforce PII guardrails on upload.',
    keyFiles: [
      'data/generate_synthetic.py',
      'data/sample/subjects.csv',
      'data/sample/labs.csv',
      'data/sample/adverse_events.csv',
      'data/sample/ground_truth.csv',
      'infra/setup.sh',
      'infra/schema.sql',
      'backend/app/config.py',
      'backend/app/services/ingest.py',
      'backend/tests/test_ingest.py',
    ],
    steps: [
      {
        stepCode: '1.1',
        title: 'Local Tooling & SDKs',
        details: 'Install Google GenAI Python SDK (>= 3.2.0), FastAPI, GCP client libraries, Firebase Admin, Pytest, and @google/genai.',
        command:
          'pip install -U "google-genai>=3.2.0" fastapi uvicorn[standard] python-multipart pydantic pydantic-settings google-cloud-bigquery google-cloud-storage firebase-admin pytest httpx && npm install @google/genai@latest',
      },
      {
        stepCode: '1.2',
        title: 'Generate Seeded Synthetic Dataset',
        details: 'Produces 60 subjects (PT-1001 to PT-1060), 1,800 lab records across Weeks 0, 2, 4, 8, 12, 9 adverse events, and ground_truth.csv (12 flags: 4 High, 5 Medium, 3 Low).',
        command: 'python3 data/generate_synthetic.py --out data/sample',
      },
      {
        stepCode: '1.3',
        title: 'Provision GCP Infrastructure',
        details: 'Enables 7 APIs, creates Artifact Registry (cliniq-repo), GCS bucket (${PROJECT_ID}-cliniq-staging, 30-day lifecycle), BigQuery dataset (cliniq), 7 tables, and 3 reporting views.',
        command: 'export PROJECT_ID="<YOUR_HACKATHON_PROJECT_ID>" && export REGION="us-central1" && bash infra/setup.sh',
      },
      {
        stepCode: '1.4',
        title: 'Implement Ingest & PII Guardrails',
        details: 'Blocks name, dob, phone, email, address, ssn, mrn with HTTP 422; stages raw CSVs to GCS and inserts rows into BigQuery.',
        command: 'PYTHONPATH=backend:. pytest backend/tests/test_ingest.py -v',
      },
    ],
    checklist: [
      {
        id: 's1-pytest',
        label: 'Run test_ingest.py unit suite cleanly',
        verificationHint: 'PYTHONPATH=backend:. pytest backend/tests/test_ingest.py -v',
      },
      {
        id: 's1-pii-422',
        label: 'Verify CSV containing a `dob` column returns HTTP 422',
        verificationHint: 'PII guardrail rejects direct identifiers before staging',
      },
      {
        id: 's1-bq-counts',
        label: 'Verify sample upload loads 60 subjects, 1,800 labs, and 9 AE rows in BigQuery',
        verificationHint: 'Inspect cliniq.raw_subjects, raw_labs, raw_adverse_events',
      },
    ],
  },
  {
    sprint: 2,
    title: 'Deterministic Rules & Statistical Anomaly Detection Engine',
    goal: 'Build rules.py and anomaly.py to detect all 12 ground-truth signals with machine-readable FindingRecord evidence.',
    keyFiles: [
      'backend/app/services/rules.py',
      'backend/app/services/anomaly.py',
      'backend/tests/test_detection.py',
    ],
    steps: [
      {
        stepCode: '2.1',
        title: 'Deterministic Rules (`rules.py`)',
        details: 'Implement 8 protocol integrity rules covering missing required labs, duplicates, negative hemoglobin, unit mismatches, missing visits, AE date order, pre-enrolment AEs, and serious/mild contradictions.',
      },
      {
        stepCode: '2.2',
        title: 'Statistical & Cross-Signal Anomaly Detection (`anomaly.py`)',
        details: 'Implement Modified Z-Score / IQR robust outlier check, >= 3 consecutive rising trend detector, and cross-signal hepatic correlation (rising ALT/AST + drug-related hepatic AE).',
      },
      {
        stepCode: '2.3',
        title: 'Structured Finding Output Contract & Verification',
        details: 'Emit FindingRecord payloads with {field, value, expected, source_row} evidence arrays and assert 12/12 ground-truth matches.',
        command: 'PYTHONPATH=backend:. pytest backend/tests/test_detection.py -v',
      },
    ],
    checklist: [
      {
        id: 's2-rules',
        label: 'All 8 deterministic rules implemented with structured evidence',
        verificationHint: 'Verify PT-1004, PT-1009, PT-1011, PT-1016, PT-1018, PT-1025, PT-1033, PT-1041, PT-1057',
      },
      {
        id: 's2-anomaly',
        label: 'All 3 statistical & cross-signal detectors implemented',
        verificationHint: 'Verify PT-1029 (K+ 8.4), PT-1052 (AST trend), PT-1048 (hepatic cross-signal)',
      },
      {
        id: 's2-test-12',
        label: 'test_detection.py asserts exactly 12 findings (4 High, 5 Medium, 3 Low)',
        verificationHint: 'Exact subject_id + rule_id parity with data/sample/ground_truth.csv',
      },
    ],
  },
  {
    sprint: 3,
    title: 'Gemini 4 Explanation, Gating & Hallucination Guardrail Layer',
    goal: 'Explain every finding with Gemini 4 structured JSON outputs, gate triage with gemini-decision-1, cache results in BigQuery, and block hallucinated evidence citations.',
    keyFiles: [
      'prompts/explain_finding.md',
      'prompts/summarise_report.md',
      'backend/app/services/explain.py',
      'backend/app/routers/runs.py',
      'backend/app/routers/reviews.py',
      'backend/tests/test_explain.py',
    ],
    steps: [
      {
        stepCode: '3.1',
        title: 'Prompt Templates (`/prompts/*.md`)',
        details: 'Author explain_finding.md and summarise_report.md enforcing cautious clinical data quality wording ("may indicate", "suggested next checks") without diagnoses.',
      },
      {
        stepCode: '3.2',
        title: 'Decisions API Gating, Gemini 4 Explanation & Citation Validator',
        details: 'Lookup SHA-256 cache_key in cliniq.explanations -> score urgency via gemini-decision-1 (v1beta, 150–250 ms) -> generate response_schema JSON via gemini-4-hydrogen/neon (v1) -> validate all cited numbers/fields.',
      },
      {
        stepCode: '3.3',
        title: 'FastAPI Endpoints & Explanation Tests',
        details: 'Expose POST /api/runs, GET /api/runs/{id}, GET /api/runs/{id}/findings, POST /api/findings/{id}/review, and GET /api/runs/{id}/report.',
        command: 'pytest backend/tests/test_explain.py',
      },
    ],
    checklist: [
      {
        id: 's3-grounded',
        label: 'test_explain.py validates grounded structured JSON output',
        verificationHint: 'Checks <= 60 word plain_english_summary and required schema fields',
      },
      {
        id: 's3-hallucination',
        label: 'Mocked ungrounded number triggers deterministic fallback (`is_valid=False`)',
        verificationHint: '"Explanation unavailable — automated output failed evidence grounding check."',
      },
      {
        id: 's3-cache',
        label: 'Repeat run hits BigQuery cliniq.explanations SHA-256 cache without re-billing',
        verificationHint: 'Assert zero duplicate Gemini API calls on second identical run',
      },
    ],
  },
  {
    sprint: 4,
    title: 'Frontend Dashboard, Human-in-the-Loop UI & Cloud Deployment',
    goal: 'Build the React + Vite + TypeScript + Tailwind frontend with 6 core screens, enforce UI guardrails, and deploy to Cloud Run + Firebase Hosting.',
    keyFiles: [
      'frontend/src/pages/LoginPage.tsx',
      'frontend/src/pages/UploadPage.tsx',
      'frontend/src/pages/DashboardPage.tsx',
      'frontend/src/pages/FindingsTablePage.tsx',
      'frontend/src/pages/FindingDetailDrawer.tsx',
      'frontend/src/pages/ReviewReportPage.tsx',
      'infra/deploy_backend.sh',
      'infra/deploy_frontend.sh',
    ],
    steps: [
      {
        stepCode: '4.1',
        title: 'UI Guardrails & Clinical Design System',
        details: 'Apply Deep Navy (#0F172A), Clinical Teal (#0D9488), White (#FFFFFF), persistent prototype top banner on every route, and AI transparency label on every explanation card.',
      },
      {
        stepCode: '4.2',
        title: 'Build 6 Core Screens (`frontend/src/pages/`)',
        details: 'Implement Login, Upload, Dashboard, Findings Table, Finding Detail Drawer, and Review Report with CSV export.',
      },
      {
        stepCode: '4.3',
        title: 'Deploy Backend to Cloud Run',
        details: 'Package FastAPI container and publish to Google Cloud Run via Artifact Registry.',
        command: 'bash infra/deploy_backend.sh',
      },
      {
        stepCode: '4.4',
        title: 'Deploy Frontend to Firebase Hosting',
        details: 'Build static Vite bundle and deploy to Firebase Hosting.',
        command: 'bash infra/deploy_frontend.sh',
      },
    ],
    checklist: [
      {
        id: 's4-banners',
        label: 'Persistent synthetic-data banner & AI transparency labels visible on all required views',
        verificationHint: 'Confirm exact wording from Sprint 4.1 on every route',
      },
      {
        id: 's4-deploy',
        label: 'Backend live on Cloud Run and Frontend live on Firebase Hosting',
        verificationHint: 'Verify end-to-end API connectivity and allow-listed Google Sign-In',
      },
      {
        id: 's4-demo',
        label: 'Dry-run complete < 3-minute judging demo flow including PT-1048 review and CSV export',
        verificationHint: 'PII 422 check -> Sample dataset -> KPIs -> PT-1048 Confirm -> CSV export',
      },
    ],
  },
];

/**
 * Live judging demo script (< 3 minutes) from Sprint 4.
 */
export const LIVE_DEMO_STEPS = [
  {
    step: 1,
    title: 'Authenticate on Firebase Hosting',
    detail: 'Open Firebase Hosting URL and sign in with an allow-listed Google account.',
  },
  {
    step: 2,
    title: 'Demonstrate Guardrails & PII Rejection',
    detail: 'Highlight persistent synthetic-data banner and upload a CSV with a `name` column to demonstrate HTTP 422 rejection.',
  },
  {
    step: 3,
    title: 'Run Sample Dataset & Review Dashboard KPIs',
    detail: 'Click "Use sample dataset", trigger analysis, and present 12 potential flags, 4 high priority, 8 for review, plus the Gemini executive summary.',
  },
  {
    step: 4,
    title: 'Triage PT-1048 & Export Audit Report',
    detail: 'Open PT-1048 (rising ALT/AST + hepatic AE) in Finding Detail Drawer, inspect grounded evidence + AI explanation, record "Confirm" + follow-up note, and export the review-ready CSV report.',
  },
] as const;

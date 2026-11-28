# ClinIQ AI — Project Structure Documentation

> **Concept Prototype Notice:** *Concept prototype - synthetic data only. Not for clinical decision-making.*
>
> Generated from `IMPLEMENTATION_PLAN_a8cbf8ba.md`. This document specifies the complete directory structure, module responsibilities, cloud warehouse schema, FastAPI endpoints, detection rules, Gemini 4 guardrails, frontend screens, and 4-sprint verification workflow for ClinIQ AI.

---

## 1. Repository Directory Tree

```text
cliniq-ai/
├── backend/                          [Sprint 1]
│   ├── app/                          [Sprint 1]
│   │   ├── main.py                   [Sprint 1] FastAPI ASGI entrypoint, Firebase Auth & router registration
│   │   ├── config.py                 [Sprint 1] Centralized Gemini 4 model IDs & GCP settings
│   │   ├── routers/                  [Sprint 3]
│   │   │   ├── ingest.py             [Sprint 1] CSV upload endpoint & HTTP 422 PII rejection surface
│   │   │   ├── runs.py               [Sprint 3] POST /api/runs, GET /api/runs/{id}, /findings, /report
│   │   │   └── reviews.py            [Sprint 3] POST /api/findings/{id}/review human audit log writer
│   │   └── services/                 [Sprint 1]
│   │       ├── ingest.py             [Sprint 1] PII guardrail validator, GCS stager & BigQuery loader
│   │       ├── rules.py              [Sprint 2] 8 deterministic clinical integrity rules
│   │       ├── anomaly.py            [Sprint 2] Robust outlier, rising trend & cross-signal hepatic detector
│   │       └── explain.py            [Sprint 3] BigQuery SHA-256 cache, gemini-decision-1, Gemini 4 & citation validator
│   └── tests/                        [Sprint 1]
│       ├── test_ingest.py            [Sprint 1] Verifies HTTP 422 PII rejection & sample load counts
│       ├── test_detection.py         [Sprint 2] Asserts 12/12 ground-truth findings (4 High, 5 Medium, 3 Low)
│       └── test_explain.py           [Sprint 3] Tests grounded JSON, hallucination fallback & BigQuery cache hit
├── data/                             [Sprint 1]
│   ├── generate_synthetic.py         [Sprint 1] Seeded generator (60 subjects, 1,800 labs, 9 AEs, 12 flags)
│   └── sample/                       [Sprint 1]
│       ├── subjects.csv              [Sprint 1] PT-1001 to PT-1060 enrolment table
│       ├── labs.csv                  [Sprint 1] 1,800 longitudinal lab records (Weeks 0, 2, 4, 8, 12)
│       ├── adverse_events.csv        [Sprint 1] 9 adverse event rows incl. PT-1048 hepatic AE
│       └── ground_truth.csv          [Sprint 1] 12 planted ground-truth flags manifest
├── infra/                            [Sprint 1]
│   ├── setup.sh                      [Sprint 1] Enables 7 GCP APIs, Artifact Registry, GCS bucket & BigQuery dataset
│   ├── schema.sql                    [Sprint 1] 7 partitioned/clustered BigQuery tables & 3 reporting views
│   ├── deploy_backend.sh             [Sprint 4] Builds container to cliniq-repo & deploys to Cloud Run
│   └── deploy_frontend.sh            [Sprint 4] Builds Vite bundle & deploys to Firebase Hosting
├── prompts/                          [Sprint 3]
│   ├── explain_finding.md            [Sprint 3] Individual finding explanation prompt (non-diagnostic language)
│   └── summarise_report.md           [Sprint 3] Executive run-level summary prompt
├── frontend/                         [Sprint 4]
│   └── src/                          [Sprint 4]
│       └── pages/                    [Sprint 4]
│           ├── LoginPage.tsx         [Sprint 4] Screen 1: Firebase Google Sign-In with allow-list check
│           ├── UploadPage.tsx        [Sprint 4] Screen 2: CSV drag-and-drop, sample loader & HTTP 422 alert
│           ├── DashboardPage.tsx     [Sprint 4] Screen 3: KPIs (12 | 4 | 8), breakdown charts & executive summary
│           ├── FindingsTablePage.tsx [Sprint 4] Screen 4: Sortable/filterable findings triage queue
│           ├── FindingDetailDrawer.tsx [Sprint 4] Screen 5: Evidence table, AI explanation & human review form
│           └── ReviewReportPage.tsx  [Sprint 4] Screen 6: Printable report & one-click CSV export
├── PROJECT_STRUCTURE.md              [Sprint 1] Generated project structure reference (this document)
└── Design.md                         [Sprint 1] Living architecture & feature documentation
```

---

## 2. Architecture & Data Pipeline Summary

```text
CSV Upload (React / Firebase Hosting)
   │  [PII Guardrail: Blocks name, dob, phone, email, address, ssn, mrn with HTTP 422]
   ▼
FastAPI Backend (Cloud Run) ──► GCS Staging (gs://<PROJECT_ID>-cliniq-staging, 30-day lifecycle)
   │
   ▼
BigQuery (`cliniq` dataset: raw_subjects, raw_labs, raw_adverse_events)
   │
   ├──► Detection Layer (`rules.py` + `anomaly.py`) ──► BigQuery (`findings`)
   │
   ├──► Gemini 4 Reasoning & Gating (`explain.py`)
   │       • BigQuery SHA-256 cache lookup (`cliniq.explanations`)
   │       • `gemini-decision-1` (v1beta): Fast 150–250ms severity/triage gating (zero output tokens)
   │       • `gemini-4-hydrogen` / `gemini-4-neon` (v1): Structured JSON explanation + executive summary
   │       • Citation validator guardrail (rejects hallucinated numbers/fields)
   │
   └──► Human-in-the-Loop Review (`reviews` table: Confirm / Dismiss / Needs follow-up + notes)
```

---

## 3. Centralized Model & Security Guardrails

- **Centralized Model Config (`backend/app/config.py`):**
  - `gemini-decision-1` (`v1beta`) — Fast 150–250 ms triage urgency and confidence gating
  - `gemini-4-hydrogen` (`v1`) — Primary structured JSON explanation and executive summary
  - `gemini-4-neon` (`v1`) — Secondary structured JSON explanation and synthesis
  - `gemini-4-carbon` (`v1`) — Verified auxiliary Gemini 4 model ID
- **Prohibited Gemini 4 API Parameters:** Do not pass custom `temperature`, `top_p`, `top_k`, legacy `thinking_budget`, `minimal` thinking level on `gemini-4-neon` / `gemini-4-hydrogen`, or manual context-caching calls (implicit caching activates automatically >= 4,096 tokens).
- **PII Guardrail (`backend/app/services/ingest.py`):** Rejects uploads containing `name`, `dob`, `phone`, `email`, `address`, `ssn`, or `mrn` with HTTP `422`.
- **Citation Grounding Fallback (`backend/app/services/explain.py`):** `"Explanation unavailable — automated output failed evidence grounding check."`
- **Persistent Frontend Guardrails:**
  - Top banner on every route: `"Concept prototype - synthetic data only. Not for clinical decision-making."`
  - Explanation card notice: `"AI-generated - verify with a domain expert"`

---

## 4. Detection Engine & 12 Planted Ground-Truth Flags

| # | Subject ID | Rule / Detector ID | Severity | Source Module | Planted Evidence |
| :--- | :--- | :--- | :--- | :--- | :--- |
| 1 | `PT-1004` | `RULE_IMPLAUSIBLE_VALUE` | High | `rules.py` | Hemoglobin = `-13.8 g/dL` |
| 2 | `PT-1011` | `RULE_AE_SERIOUS_SEVERITY` | High | `rules.py` | `serious == 'Y'` paired with `severity == 'mild'` |
| 3 | `PT-1029` | `ANOM_ROBUST_OUTLIER` | High | `anomaly.py` | Potassium = `8.4 mmol/L` (Modified Z-Score / IQR fence) |
| 4 | `PT-1048` | `ANOM_CROSS_SIGNAL_HEPATIC` | High | `anomaly.py` | Rising ALT/AST (`78 -> 164 -> 295 U/L`) + drug-related hepatic AE |
| 5 | `PT-1009` | `RULE_UNIT_MISMATCH` | Medium | `rules.py` | Creatinine reported in `umol/L` |
| 6 | `PT-1033` | `RULE_UNIT_MISMATCH` | Medium | `rules.py` | Glucose reported in `mmol/L` |
| 7 | `PT-1018` | `RULE_AE_DATE_ORDER` | Medium | `rules.py` | Adverse event `end_date < start_date` |
| 8 | `PT-1025` | `RULE_PRE_ENROL_EVENT` | Medium | `rules.py` | Adverse event `start_date < enrol_date` |
| 9 | `PT-1052` | `ANOM_CONSECUTIVE_TREND` | Medium | `anomaly.py` | AST >= 3 consecutive rising readings (`44 -> 68 -> 96 U/L`) |
| 10 | `PT-1041` | `RULE_MISSING_REQUIRED` | Low | `rules.py` | Week 8 hemoglobin blank/null |
| 11 | `PT-1016` | `RULE_DUPLICATE_RECORD` | Low | `rules.py` | Exact duplicate Week 4 glucose row |
| 12 | `PT-1057` | `RULE_MISSING_VISIT` | Low | `rules.py` | Missing scheduled Week 8 lab panel |

---

## 5. BigQuery Warehouse (`infra/schema.sql`) & FastAPI Surface (`backend/app/routers/`)

### BigQuery Tables (7) & Reporting Views (3)
- **Tables:** `raw_subjects`, `raw_labs`, `raw_adverse_events`, `runs`, `findings`, `explanations`, `reviews`
- **Views:** `v_findings_by_severity`, `v_findings_by_category`, `v_open_high_priority`

### FastAPI Endpoints
- `POST /api/runs` — Runs detection + Gemini 4 explanation for `batch_id`, writes `cliniq.runs`, returns `run_id`.
- `GET /api/runs/{id}` — Returns run status, KPIs (`12` potential flags, `4` high priority, `8` for review), and executive summary.
- `GET /api/runs/{id}/findings` — Supports filtering by `severity`, `category`, and `subject_id`.
- `POST /api/findings/{id}/review` — Appends `{decision, note, reviewed_by, reviewed_at}` to `cliniq.reviews`.
- `GET /api/runs/{id}/report` — Returns review-ready JSON or downloadable CSV (`?format=csv`).

---

## 6. 4-Sprint Build Verification Commands

- **Sprint 1:**
  - `python3 data/generate_synthetic.py --out data/sample`
  - `export PROJECT_ID="<YOUR_HACKATHON_PROJECT_ID>" && export REGION="us-central1" && bash infra/setup.sh`
  - `PYTHONPATH=backend:. pytest backend/tests/test_ingest.py -v`
- **Sprint 2:**
  - `PYTHONPATH=backend:. pytest backend/tests/test_detection.py -v`
- **Sprint 3:**
  - `pytest backend/tests/test_explain.py`
- **Sprint 4:**
  - `bash infra/deploy_backend.sh`
  - `bash infra/deploy_frontend.sh`

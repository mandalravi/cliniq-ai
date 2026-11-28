# ClinIQ AI — Step-by-Step Implementation Plan (4-Sprint Build & Deployment Guide)

**Concept Prototype Notice:** *Concept prototype - synthetic data only. Not for clinical decision-making.*

---

## 1. Architecture & System Overview
ClinIQ AI converts raw clinical trial tables (`subjects.csv`, `labs.csv`, `adverse_events.csv`) into explainable, severity-prioritised quality insights through a human-in-the-loop workflow:

```
CSV Upload (React/Firebase)
   │  [PII Guardrail: Blocks name, dob, phone, email, address, ssn, mrn]
   ▼
FastAPI Backend (Cloud Run) ──► GCS Staging (gs://<PROJECT_ID>-cliniq-staging)
   │
   ▼
BigQuery (`cliniq` dataset: raw_subjects, raw_labs, raw_adverse_events)
   │
   ├──► Detection Layer (`rules.py` + `anomaly.py`) ──► BigQuery (`findings`)
   │
   ├──► Gemini 4 Reasoning & Gating (`explain.py`)
   │       • `gemini-decision-1` (v1beta): Fast 150-250ms severity/triage gating
   │       • `gemini-4-hydrogen` / `gemini-4-neon`: Structured JSON explanation + executive summary
   │       • Strict citation validator (rejects hallucinated numbers/fields) + BigQuery cache
   │
   └──► Human-in-the-Loop Review (`reviews` table: Confirm / Dismiss / Needs follow-up + notes)
```

---

## 2. Hackathon Account & Resource Checklist (Pre-Sprint Kickoff)
1. **Isolated Browser & AI Studio Setup:**
   - Open a dedicated browser profile and log into `https://ai.studio` with the temporary hackathon credentials.
   - Open `https://aistudio.google.com/api-keys` → **Import project** → select your assigned hackathon project → copy your Tier 3 API key.
   - Note your `PROJECT_ID` from `https://aistudio.google.com/projects`.
   - Monitor spend caps at `https://aistudio.google.com/spend` to avoid HTTP `429` throttling.
2. **Account Lifecycle & Security Guardrails:**
   - **24-Hour Wipe:** Temporary hackathon accounts and cloud resources are deleted the day after the hackathon. Push code to your personal Git repository and export all artifacts before the event closes.
   - **Zero Secret Exposure:** Never commit API keys or `.env` files to GitHub. Automated scanners revoke keys immediately if exposed in commit history.
   - **Fair-Use Quota:** Do not run automated high-volume load tests.
3. **Gemini 4 API Rules:**
   - Centralize verified model IDs (`gemini-4-hydrogen`, `gemini-4-neon`, `gemini-4-carbon`, `gemini-decision-1`) in `backend/app/config.py`.
   - Use `genai.Client()` (v1) for model calls and `genai.Client(http_options={"api_version": "v1beta"})` for `gemini-decision-1` and Managed Agents.
   - **Do NOT** pass custom `temperature`, `top_p`, `top_k`, or legacy `thinking_budget` fields to Gemini 4 models.
   - **Do NOT** pass `minimal` thinking level to `gemini-4-neon` or `gemini-4-hydrogen` (use `low`, `medium`, `high`, or `xhigh`).
   - **Do NOT** call manual context-caching endpoints on Gemini 4 models (implicit caching runs automatically on prompts >= 4,096 tokens).

---

## 3. Sprint-by-Sprint Execution Plan

### Sprint 1 — Foundation, Synthetic Data & Ingest Pipeline
**Goal:** Establish repository structure, provision GCP/BigQuery/GCS, generate seeded synthetic trial data with 12 planted ground-truth flags, and enforce PII guardrails on upload.

* **Step 1.1 — Local Tooling & SDKs:**
  ```bash
  pip install -U "google-genai>=3.2.0" fastapi uvicorn[standard] python-multipart pydantic pydantic-settings google-cloud-bigquery google-cloud-storage firebase-admin pytest httpx
  npm install @google/genai@latest
  ```
* **Step 1.2 — Generate Seeded Synthetic Dataset (`data/generate_synthetic.py`):**
  - Produces 60 subjects (`PT-1001` to `PT-1060`), 1,800 lab records across Weeks 0, 2, 4, 8, 12, and 9 adverse events, plus `ground_truth.csv` documenting 12 planted anomalies (4 High, 5 Medium, 3 Low).
  ```bash
  python3 data/generate_synthetic.py --out data/sample
  ```
* **Step 1.3 — Provision GCP Infrastructure (`infra/setup.sh` & `infra/schema.sql`):**
  - Enables `run`, `bigquery`, `storage`, `aiplatform`, `artifactregistry`, `firebase`, and `identitytoolkit` APIs.
  - Creates Artifact Registry (`cliniq-repo`), GCS bucket (`${PROJECT_ID}-cliniq-staging`) with 30-day lifecycle, BigQuery dataset (`cliniq`), 7 partitioned/clustered tables (`raw_subjects`, `raw_labs`, `raw_adverse_events`, `runs`, `findings`, `explanations`, `reviews`), and 3 reporting views (`v_findings_by_severity`, `v_findings_by_category`, `v_open_high_priority`).
  ```bash
  export PROJECT_ID="<YOUR_HACKATHON_PROJECT_ID>"
  export REGION="us-central1"
  bash infra/setup.sh
  ```
* **Step 1.4 — Implement Ingest & Guardrails (`backend/app/services/ingest.py`):**
  - Rejects any CSV containing forbidden direct identifier headers (`name`, `dob`, `phone`, `email`, `address`, `ssn`, `mrn`) with HTTP `422`.
  - Stages raw CSVs to `gs://${GCS_BUCKET}/raw/{batch_id}/` and inserts structured rows into BigQuery.
* **Sprint 1 Verification & Demo:**
  - Run `PYTHONPATH=backend:. pytest backend/tests/test_ingest.py -v`.
  - Upload a test CSV with a `dob` column → verify HTTP `422` rejection.
  - Upload `data/sample/*.csv` → verify 60 subjects, 1,800 lab rows, and 9 AE rows in BigQuery.

---

### Sprint 2 — Deterministic Rules & Statistical Anomaly Detection Engine
**Goal:** Build `rules.py` and `anomaly.py` to detect all 12 ground-truth signals with machine-readable evidence records.

* **Step 2.1 — Deterministic Rules (`backend/app/services/rules.py`):**
  - `RULE_MISSING_REQUIRED`: Flags blank/null required lab values (`PT-1041` Week 8 hemoglobin).
  - `RULE_DUPLICATE_RECORD`: Flags exact duplicate lab/AE entries (`PT-1016` Week 4 glucose).
  - `RULE_IMPLAUSIBLE_VALUE`: Flags physiologically impossible values such as negative hemoglobin (`PT-1004` hemoglobin = `-13.8 g/dL`, Severity: `High`).
  - `RULE_UNIT_MISMATCH`: Flags unit discrepancies against test standards (`PT-1009` creatinine in `umol/L`; `PT-1033` glucose in `mmol/L`, Severity: `Medium`).
  - `RULE_MISSING_VISIT`: Flags missing scheduled visit windows (`PT-1057` missing Week 8 labs, Severity: `Low`).
  - `RULE_AE_DATE_ORDER`: Flags `end_date < start_date` (`PT-1018`, Severity: `Medium`).
  - `RULE_PRE_ENROL_EVENT`: Flags AE `start_date < enrol_date` (`PT-1025`, Severity: `Medium`).
  - `RULE_AE_SERIOUS_SEVERITY`: Flags `serious == 'Y'` paired with `severity == 'mild'` (`PT-1011`, Severity: `High`).
* **Step 2.2 — Statistical & Cross-Signal Anomaly Detection (`backend/app/services/anomaly.py`):**
  - `ANOM_ROBUST_OUTLIER`: Per-test Modified Z-Score (`0.6745 * (x - median) / MAD`) and IQR fence check (`PT-1029` potassium = `8.4 mmol/L`, Severity: `High`).
  - `ANOM_CONSECUTIVE_TREND`: Detects >= 3 consecutive strictly rising lab measurements (`PT-1052` AST `44 -> 68 -> 96 U/L`, Severity: `Medium`).
  - `ANOM_CROSS_SIGNAL_HEPATIC`: Combines rising ALT/AST trend (`78 -> 164 -> 295 U/L`) with a drug-related hepatic AE on the same subject (`PT-1048`, Severity: `High`).
* **Step 2.3 — Structured Finding Output Contract:**
  - Every detector emits a `FindingRecord`: `{finding_id, subject_id, category, rule_id, severity, evidence: [{field, value, expected, source_row}], detection_method, score, status: "open"}`.
* **Sprint 2 Verification & Demo:**
  - Write `backend/tests/test_detection.py` asserting that running detection on `data/sample/` yields **12 findings** (4 High, 5 Medium, 3 Low) matching every `subject_id` and `rule_id` in `data/sample/ground_truth.csv`.

---

### Sprint 3 — Gemini 4 Explanation, Gating & Hallucination Guardrail Layer
**Goal:** Explain every finding using Gemini 4 structured JSON outputs, gate triage with `gemini-decision-1`, cache results in BigQuery, and block hallucinated evidence citations.

* **Step 3.1 — Prompt Templates (`/prompts/explain_finding.md` & `/prompts/summarise_report.md`):**
  - Keep prompts in `/prompts/*.md` for direct iteration in Google AI Studio.
  - Enforce cautious clinical data quality language (*"may indicate"*, *"suggested next checks"*), prohibiting diagnoses or treatment recommendations.
* **Step 3.2 — Decisions API Triage & Gemini 4 Explanation (`backend/app/services/explain.py`):**
  - **Cache Lookup:** Query `cliniq.explanations` by deterministic SHA-256 `cache_key` of `{rule_id, severity, evidence}` so reruns do not re-bill tokens.
  - **Fast Gating (`gemini-decision-1` on `v1beta`):** Score triage urgency and confidence in 150–250 ms with zero output tokens.
  - **Structured Explanation (`gemini-4-hydrogen` or `gemini-4-neon`):** Pass `response_schema` enforcing:
    ```json
    {
      "plain_english_summary": "string (<= 60 words)",
      "why_it_may_matter": "string",
      "confidence": "low | medium | high",
      "suggested_next_checks": ["string"],
      "assumptions_or_limits": "string",
      "evidence_cited": ["string"]
    }
    ```
  - **Citation Validator Guardrail:** Extract all numeric literals and field names from `evidence_cited` and `plain_english_summary`. Verify every cited number/field exists in the input `finding.evidence`. If an ungrounded value is detected, mark `is_valid=False` and return `"Explanation unavailable — automated output failed evidence grounding check."`
  - **Executive Run Summary:** Generate run-level themes, counts by severity/category, and top review priorities (`summarise_report.md`).
* **Step 3.3 — FastAPI Endpoints (`backend/app/routers/`):**
  - `POST /api/runs`: Triggers detection + Gemini explanation for a `batch_id`, stores summary in `cliniq.runs`, returns `run_id`.
  - `GET /api/runs/{id}`: Returns run status, KPIs (`12` potential flags, `4` high priority, `8` for review), and executive summary.
  - `GET /api/runs/{id}/findings`: Supports filtering by `severity`, `category`, and `subject_id`.
  - `POST /api/findings/{id}/review`: Appends `{decision, note, reviewed_by, reviewed_at}` to `cliniq.reviews`.
  - `GET /api/runs/{id}/report`: Returns review-ready JSON or downloadable CSV report.
* **Sprint 3 Verification & Demo:**
  - Run `pytest backend/tests/test_explain.py` testing (a) valid grounded JSON response, (b) fallback trigger when a mocked Gemini response cites an invented number, and (c) BigQuery cache hit on repeat run.

---

### Sprint 4 — Frontend Dashboard, Human-in-the-Loop UI & Cloud Deployment
**Goal:** Build the React + Vite + TypeScript + Tailwind frontend, enforce UI guardrails, and deploy backend to Cloud Run and frontend to Firebase Hosting.

* **Step 4.1 — UI Guardrails & Design System:**
  - Calm clinical palette: Deep Navy (`#0F172A`), Clinical Teal (`#0D9488`), crisp White (`#FFFFFF`), and high-contrast severity badges (`High`: Red `#DC2626`, `Medium`: Amber `#D97706`, `Low`: Blue `#2563EB`).
  - **Persistent Top Banner on Every Route:** `"Concept prototype - synthetic data only. Not for clinical decision-making."`
  - **AI Transparency Label on Every Explanation Card:** `"AI-generated - verify with a domain expert"`
* **Step 4.2 — Six Core Screens (`frontend/src/pages/`):**
  1. **Login:** Firebase Google Sign-In with allow-list error feedback.
  2. **Upload:** Drag-and-drop zones for `subjects.csv`, `labs.csv`, `adverse_events.csv` + one-click **"Use sample dataset"** button + PII rejection alert banner.
  3. **Dashboard:** KPI cards (`12 Potential flags` | `4 High priority` | `8 For review`), severity & category breakdown charts, and Gemini executive summary card.
  4. **Findings Table:** Sortable/filterable table showing Severity, Subject ID, Category, Machine Evidence summary, Gemini plain-English explanation, and Suggested Next Check.
  5. **Finding Detail Drawer:** Slide-over panel showing raw source row evidence table, full Gemini explanation + confidence badge + assumptions/limits, and human review form (`Confirm` / `Dismiss` / `Needs follow-up` + free-text note + audit trail).
  6. **Review Report:** Printable summary view + one-click CSV export (`GET /api/runs/{id}/report?format=csv`).
* **Step 4.3 — Deploy Backend to Cloud Run (`infra/deploy_backend.sh`):**
  ```bash
  bash infra/deploy_backend.sh
  ```
* **Step 4.4 — Deploy Frontend to Firebase Hosting (`infra/deploy_frontend.sh`):**
  ```bash
  bash infra/deploy_frontend.sh
  ```
* **Final Live Judging Demo Flow (< 3 Minutes):**
  1. Open Firebase Hosting URL → Sign in with allow-listed Google account.
  2. Show persistent synthetic-data banner → attempt PII CSV upload (`name` column) to demonstrate `422` guardrail.
  3. Click **"Use sample dataset"** → run analysis → show Dashboard KPIs (`12` flags, `4` high priority, `8` for review) and Gemini executive summary.
  4. Open `PT-1048` (cross-signal rising ALT + hepatic AE) in Finding Detail Drawer → inspect grounded evidence + AI explanation → record human decision (`Confirm` + follow-up note) → export review-ready CSV report.

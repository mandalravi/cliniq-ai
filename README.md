# ClinIQ AI — Complete Local Desktop Package

**Clinical Trial Data Quality, Multi-Artifact Trial Data Workbench & RBAC Governance Platform**

> **Notice:** *Concept prototype - synthetic data only. Not for clinical decision-making.*

---

## 1. Quick Start (Run on Local Desktop in 4 Steps)

### Prerequisites
- **Node.js v20.0.0+** (LTS recommended) and **npm v10+**
- A **Google Gemini API Key** from [Google AI Studio](https://aistudio.google.com/apikey) (used server-side only by `/api/runs` and Gemini TTS video narration)
- **FFmpeg** on `PATH` (optional — required only if synthesizing the Gemini TTS voice-narrated `.mp4` locally from the Demo Video Studio)
- A modern desktop browser (Chrome, Edge, Safari, or Firefox)

### Step 1 — Extract the Package
Unzip `cliniq-ai-desktop-package.zip` and open a terminal inside the extracted folder:

```bash
cd cliniq-ai-desktop
```

### Step 2 — Configure Environment Variables
Copy `.env.example` to `.env` and set your Gemini API key:

```bash
# macOS / Linux
cp .env.example .env

# Windows (PowerShell)
Copy-Item .env.example .env
```

Edit `.env`:

```env
GEMINI_API_KEY="YOUR_GEMINI_API_KEY_HERE"
APP_URL="http://localhost:3000"
PORT=3000
```

> **Security Note:** Never commit `.env` to Git. `GEMINI_API_KEY` is read strictly on the Node.js Express backend (`/server/*`) and is never exposed to browser bundles.

### Step 3 — Install Dependencies

```bash
npm install
```

### Step 4 — Launch ClinIQ AI Locally

**Development Mode (Express API + Vite Middleware on Port 3000):**
```bash
npm run dev
```

**Production Build & Run:**
```bash
npm run build
NODE_ENV=production npm start
```

Open your browser to:
```
http://localhost:3000
```

---

## 2. Firebase Authentication & Firestore Setup on Localhost

ClinIQ AI ships pre-wired to its provisioned Firebase project via `/firebase-applet-config.json`:
- **Auth Provider:** Google Sign-In (`signInWithPopup`) — `localhost` is authorized by default in Firebase Authentication.
- **Firestore Database:** `YOUR_FIRESTORE_DATABASE_ID`
- **Two-Tier RBAC Approval Gate:**
  - **Super Admin (Bootstrapped):** `super.admin@cliniq.trial` automatically receives `super_admin` + `approved` status and controls `/admins/{uid}` role grants.
  - **New Users:** Signing in with any other Google account creates a `pending` access request in `/workspace_users/{uid}`. Once an Admin or Super Admin clicks **Approve** in **Admin & Approvals**, the waiting user's browser unlocks automatically in real time.

> If you want to deploy ClinIQ AI against your own Firebase project later, replace `/firebase-applet-config.json` with your project's Web SDK config, update `bootstrapSuperAdminEmail` in `/src/config/appConfig.ts`, and deploy `/firestore.rules` with `firebase deploy --only firestore:rules`.

---

## 3. Complete Feature Suite Included in This Package

### A. Clinical Trial Data Quality Pipeline (`/server/*` + Core QA Views)
1. **Upload & PII Guardrail (`UploadPage.tsx`)**: Validates `subjects.csv`, `labs.csv`, and `adverse_events.csv` and blocks any direct identifier columns (`name`, `dob`, `phone`, `email`, `address`, `ssn`, `mrn`) with HTTP `422`.
2. **Deterministic Rules + Statistical Anomaly Engine**: Runs 8 clinical protocol rules plus Z-score, delta-jump, and cross-signal lab-vs-AE detectors.
3. **Gemini 4 Triage & Grounded Explanations**: Uses `gemini-decision-1` triage gating + `gemini-4-hydrogen` structured JSON explanations with citation verification and SHA-256 response caching.
4. **Quality Dashboard, Findings Queue, Subject Lab Trajectory Drawer & Review Report**: Human-in-the-loop Confirm / Dismiss / Needs Follow-Up sign-offs with formula-safe CSV, JSON, and Print/PDF exports.

### B. Clinical Trial Dummy Data Generator & Workbench (`WorkbenchPage.tsx`)
Covers all four interconnected clinical trial artifacts with reproducible Mulberry32 PRNG seeds:
1. **Full Clinical Trial Protocol**: Switch between 3 therapeutic templates (`CLQ-HEP-301` Phase III MASH / Hepatology, `CLQ-ONC-204` Phase II Solid Tumor Oncology, `CLQ-CVM-309` Phase III Heart Failure / Cardiometabolic) with synopsis, eligibility criteria, 7-visit Schedule of Assessments matrix, safety stopping rules, and central lab reference panel.
2. **CDASH-Aligned eCRF Specification & Live Edit-Check Tester**: 23 CDASH variables and 10 Hard Stop / Soft Query edit checks across `DM`, `VS`, `AE`, `EX`, and `LB` with live interactive validation and one-click Clean / Failing presets.
3. **EDC Subject & Clinical Domain Records**: Browse `DM`, `VS`, `AE`, `EX`, `LB`, resolve interactive Data Queries, and inspect consolidated slide-over Subject Casebooks.
4. **External Central Lab Vendor Transfers & Side-by-Side EDC Reconciliation**: Adjustable subject counts (`10`–`120`) and discrepancy rates (`0%`–`35%`), diffing Value/Unit/Date mismatches and Missing-in-EDC/Vendor records with one-click Query raising and reconciliation sign-off.
5. **Export Bundle & Analyzer Bridge**: Preview or download all 12 files as CSV, Markdown, or JSON, or stream any generated cohort directly into ClinIQ AI's Gemini 4 analyzer.

### C. Governance, Audit Trail & Stakeholder Docs
- **Admin & Approvals Console (`AdminConsolePage.tsx`)**: Approve, reject, suspend, promote/demote roles, and issue pre-approved email invites.
- **Immutable Audit Trail & Pullable Reports (`AuditAndReportsPage.tsx`)**: Append-only `/audit_logs/{logId}` ledger plus pullable CSV/JSON reports (`access_roster`, `audit_trail`, `run_history`).
- **Shareable Documentation & Demo Video Studio (`GovernanceDocsPage.tsx`)**: In-app reader & exports for `BRD.md`, `TRD.md`, `END_USER_MANUAL.md`, `Design.md`, the runnable `.zip` package, and the 1080p MP4 Demo Video Studio (with optional Gemini TTS narration).

---

## 4. Available npm Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Runs Express (`server.ts`) + Vite dev middleware on `http://localhost:3000` |
| `npm run build` | Compiles production React/Tailwind bundle into `dist/` |
| `NODE_ENV=production npm start` | Serves production `dist/` assets + `/api/*` backend on port `3000` |
| `npm run lint` | Runs strict TypeScript typechecking (`tsc --noEmit`) |
| `npx eslint firestore.rules` | Audits Firestore security rules with `@firebase/eslint-plugin-security-rules` |

---

## 5. Package Directory Structure

```text
cliniq-ai-desktop/
├── README.md                      # This local desktop setup & run guide
├── Design.md                      # Complete feature & architecture documentation
├── PROJECT_STRUCTURE.md           # Repository file map
├── package.json                   # Runtime scripts & dependencies
├── .env.example                   # Environment variable template (copy to .env)
├── server.ts                      # Unified Express + Vite full-stack entrypoint
├── firebase-applet-config.json    # Firebase Web SDK & Firestore DB configuration
├── firebase-blueprint.json        # Firestore schema blueprint
├── firestore.rules                # Deployed RBAC & immutable audit security rules
├── firestore.rules.test.ts        # Security rules test suite
├── security_spec.md               # Security invariants & threat model
├── docs/
│   ├── BRD.md                     # Business Requirements Document
│   ├── TRD.md                     # Technical Requirements Document
│   └── END_USER_MANUAL.md         # End User & Admin Operations Manual
├── prompts/                       # Versioned Gemini 4 prompt templates
├── server/
│   ├── config/serverConfig.ts     # Centralized backend configuration & models
│   ├── routes/apiRouter.ts        # REST API endpoints (/api/*)
│   ├── services/                  # Ingestion, rules, anomalies, Gemini, ZIP packager
│   ├── types/clinicalTypes.ts     # Shared clinical QA TypeScript contracts
│   └── utils/serverLogger.ts      # Structured INFO function & GenAI call logger
└── src/
    ├── App.tsx                    # Firebase Auth + RBAC approval gate + workspace shell
    ├── config/appConfig.ts        # Centralized frontend configuration
    ├── components/                # TopBar, Sidebar, FindingDrawer, LabChart, Workbench tabs
    ├── data/                      # Therapeutic templates, CDASH eCRF specs, docs data
    ├── pages/                     # Upload, Workbench, Dashboard, Findings, Report, Admin, Audit, Docs
    ├── services/                  # Firebase SDK, Governance service, API client, Workbench generator
    └── types/                     # Governance & Workbench TypeScript contracts
```

---

## 6. Troubleshooting

- **Port 3000 already in use**: Set `PORT=3001` in `.env` (or stop the process using port 3000) and open `http://localhost:3001`.
- **Gemini API 503 / Missing Key**: Confirm `.env` exists in the project root with a valid `GEMINI_API_KEY` and restart `npm run dev`.
- **Google Sign-In popup blocked**: Allow popups for `http://localhost:3000` in your browser settings.
- **Pending Approval Screen**: Sign in with the Super Admin account (`super.admin@cliniq.trial`) in another browser profile or window, open **Admin & Approvals**, and click **Approve** on the pending user.

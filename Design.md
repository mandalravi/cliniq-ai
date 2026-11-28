# ClinIQ AI — Application Design & Feature Architecture (v2.0)

## 1. Purpose & Clinical Guardrails
**ClinIQ AI** is a full-stack explainable clinical trial data quality and RBAC governance platform. It combines verified Firebase Google Sign-In with a two-tier **Super Admin / Admin approval gate** in Cloud Firestore, an append-only immutable governance **Audit Trail**, one-click **Pullable Reports** (CSV, JSON, Print/PDF), deterministic protocol rules, statistical/cross-signal anomaly detection, and evidence-grounded **Gemini 4** (`gemini-decision-1` + `gemini-4-hydrogen`) reasoning.

Mandatory safety and governance guardrails:
- **Persistent Clinical Prototype Banner** on every view: `"Concept prototype - synthetic data only. Not for clinical decision-making."`
- **AI Transparency Notice** on every explanation card and executive run summary: `"AI-generated - verify with a domain expert"`
- **Strict PII Rejection (`HTTP 422`)**: Blocks CSV uploads containing direct identifier headers (`name`, `dob`, `phone`, `email`, `address`, `ssn`, `mrn`) before staging.
- **Two-Tier RBAC Approval Gate**: Only users approved by an **Admin** or **Super Admin** enter the workspace; Super Admin (`super.admin@cliniq.trial`) bootstraps automatically and controls `/admins/{uid}` privilege grants.
- **Immutable Audit Ledger**: `/audit_logs/{logId}` strictly prohibits updates and deletions (`allow update, delete: if false;`) even for Super Admins.

---

## 2. Firebase & Firestore Governance Architecture

| Artifact / Collection | Role |
| --- | --- |
| `/firebase-blueprint.json` | Schema blueprint for `WorkspaceUser`, `AdminGrant`, `AccessInvite`, `AuditLogEntry`, and `RunSnapshot`. |
| `/firestore.rules` | Hardened Eight Pillars security rules audited via `@firebase/eslint-plugin-security-rules` (0 errors) and deployed to Cloud Firestore. |
| `/security_spec.md` & `/firestore.rules.test.ts` | Phase 0 Security TDD invariants and "Dirty Dozen" adversarial payloads. |
| `/workspace_users/{userId}` | User profiles, clinical departments, justifications, roles, and approval lifecycle (`pending`, `approved`, `rejected`, `suspended`). |
| `/admins/{userId}` | Super Admin-only RBAC authority registry separating privilege grants from user profiles. |
| `/access_invites/{inviteId}` | Pre-approved email invitations created by Admins (`reviewer`) or Super Admins (`reviewer`/`admin`). |
| `/audit_logs/{logId}` | Append-only chronological audit trail logging sign-ins, access requests, approvals, role changes, runs, reviews, and report pulls. |
| `/run_snapshots/{runId}` | Persisted clinical quality run metrics and review tallies for cross-session report pulling. |

---

## 3. Full-Stack Codebase Map

### Backend (`/server.ts` & `/server/*`)
- `/server/services/firebaseTokenVerifier.ts`: Cryptographically verifies Firebase Auth RS256 ID tokens against Google's official public X.509 certificates (`securetoken@system.gserviceaccount.com`) with zero `firebase-admin` dependency.
- `/server/routes/apiRouter.ts`: Express API routes including `POST /api/auth/firebase-session`, `/api/ingest/*`, `/api/runs/*`, `/api/findings/:id/review`, and `/api/runs/:id/report`.
- `/server/services/{csvParser,syntheticDataService,ingestService,rulesService,anomalyService,geminiClient,citationValidator,explainService,storeService,reportService}.ts`: Deterministic 8-rule + 3-anomaly detection engine, `gemini-decision-1` triage gating, `gemini-4-hydrogen` structured JSON explanations, SHA-256 cache, and formula-safe CSV/JSON exports.
- `/server/config/serverConfig.ts` & `/server/utils/serverLogger.ts`: Centralized backend config and INFO-level function + GenAI call logger (stripping inline binary payloads).

### Frontend (`/src/*`)
- `/src/services/firebaseApp.ts`: Firebase SDK initialization (`getFirestore(app, firebaseConfig.firestoreDatabaseId)`), boot `testConnection()`, and structured `handleFirestoreError()`.
- `/src/services/governanceService.ts`: Super Admin bootstrap, real-time Firestore subscriptions, Admin/Super Admin approval actions, pre-approved invitations, immutable audit logging, run snapshot persistence, and pullable CSV/JSON governance reports.
- `/src/components/ErrorBoundary.tsx`: Global React ErrorBoundary parsing `FirestoreErrorInfo` diagnostics.
- `/src/pages/LoginPage.tsx`: Firebase Google Sign-In landing screen explaining the two-tier approval gate.
- `/src/pages/AccessPendingPage.tsx`: Waiting/resubmission screen with real-time unlock upon Admin/Super Admin approval.
- `/src/pages/AdminConsolePage.tsx`: Super Admin & Admin user approval queue, role promotion/demotion, pre-approved invitations, and quick roster export.
- `/src/pages/AuditAndReportsPage.tsx`: One-click pullable CSV/JSON reports (`access_roster`, `audit_trail`, `run_history`), persisted run history table, and filterable immutable audit trail ledger.
- `/src/pages/GovernanceDocsPage.tsx` + `/docs/{BRD,TRD,END_USER_MANUAL}.md`: In-app reader, Copy Markdown, Download `.md` (individual or 3-doc pack), and Print/PDF for the BRD, TRD, End User Manual, and Architecture Blueprint.
- `/src/pages/{UploadPage,DashboardPage,FindingsTablePage,ReviewReportPage}.tsx` & `/src/components/{ClinicalTopBar,ClinicalSidebar,FindingDetailDrawer,SubjectLabChart}.tsx`: Core clinical trial data quality workflow.
- `/src/pages/WorkbenchPage.tsx` & `/src/components/workbench/{ProtocolArtifactTab,EcrfSpecArtifactTab,EdcRecordsArtifactTab,LabReconciliationArtifactTab,ExportBundleTab}.tsx`: Clinical Trial Dummy Data Generator & Multi-Artifact Workbench.
- `/src/types/workbenchTypes.ts`, `/src/data/studyTemplatesData.ts`, & `/src/services/workbenchGenerator.ts`: Strongly typed clinical trial schemas, 3 therapeutic study templates (`CLQ-HEP-301`, `CLQ-ONC-204`, `CLQ-CVM-309`), CDASH v2.2 eCRF specifications + edit checks, Mulberry32 deterministic PRNG generator, EDC-vs-Central-Lab reconciliation engine, multi-format bundle serializer, and ClinIQ AI Analyzer CSV bridge.

---

## 4. Clinical Trial Dummy Data Generator & Workbench

The **Trial Data Workbench** (`/src/pages/WorkbenchPage.tsx`) lets approved reviewers, Admins, and Super Admins synthesize and explore four interconnected clinical trial artifacts with reproducible PRNG seeds:

1. **Full Clinical Trial Protocol (`ProtocolArtifactTab.tsx`)**: Switch between three therapeutic templates (`CLQ-HEP-301` Phase III MASH / Hepatology, `CLQ-ONC-204` Phase II Solid Tumor Oncology, `CLQ-CVM-309` Phase III Heart Failure / Cardiometabolic). Includes Synopsis, Treatment Arms, Inclusion/Exclusion Criteria, 7-visit Schedule of Assessments (SoA) Matrix, Safety Stopping Rules, and Protocol Lab Reference Ranges.
2. **CDASH-Aligned eCRF Specification & Live Edit-Check Tester (`EcrfSpecArtifactTab.tsx`)**: Inspects 23 CDASH variables and 10 Hard Stop / Soft Query edit checks across `DM`, `VS`, `AE`, `EX`, and `LB`, with a real-time interactive form tester featuring one-click Clean and Failing presets.
3. **EDC Subject & Clinical Domain Records (`EdcRecordsArtifactTab.tsx`)**: Searchable domain listings (`DM`, `VS`, `AE`, `EX`, `LB`), interactive Data Queries (answer/close workflow), and slide-over consolidated Subject Casebooks.
4. **External Central Lab Vendor Transfers & Side-by-Side EDC Reconciliation (`LabReconciliationArtifactTab.tsx`)**: Controlled discrepancy injection (`0%`–`35%`) across Value Mismatch, Unit Mismatch, Date Mismatch, Missing in EDC, and Missing in Vendor, with side-by-side comparison, raw vendor transfer inspection, one-click Query creation, and interactive reconciliation sign-off.
5. **Export Bundle & ClinIQ AI Analyzer Bridge (`ExportBundleTab.tsx`)**: Preview (table or raw) and download all 12 artifacts as formula-safe `.csv`, `.md`, or `.json` (logging `REPORT_PULLED` to Firestore `/audit_logs`), or stream any generated cohort directly into ClinIQ AI's `/api/ingest/upload` -> `/api/runs` Gemini 4 detection pipeline.

---

## 5. Local Desktop Runnable Package (`.zip`)

- **`/README.md`**: Complete local desktop installation, `.env` configuration, Firebase localhost authentication notes, npm scripts, and directory map.
- **`/server/services/desktopPackageService.ts`**: Pure Node.js PKZIP (`Deflate` + IEEE CRC-32) builder using a strict source allow-list (`src/`, `server/`, `docs/`, `prompts/`, `public/`, root configs & docs) while explicitly excluding `.env*` secrets, `node_modules/`, `dist/`, `.git/`, private keys, and symlinks.
- **`GET /api/package/manifest` & `GET /api/package/download-zip`**: Authenticated Express endpoints streaming `cliniq-ai-desktop-package.zip` wrapped cleanly in `cliniq-ai-desktop/`.
- **`/src/components/DesktopPackageCard.tsx`** (mounted in **BRD / TRD / Manual**): Displays live file count, source size, copyable 4-step terminal Quick Start commands, and one-click `.zip` download with `REPORT_PULLED` audit logging.

---

## 6. Product Demo Video Studio (`1080p MP4` + Gemini TTS)

- **`/scripts/buildDemoVideo.py` -> `/public/demo/cliniq-ai-demo.mp4` & `/public/demo/slides/slide-{1..6}.png`**: Generates 6 crisp 1920x1080 storyboard slides; `/public/demo/cliniq-ai-demo.mp4` ships with synchronized 1m 57s Gemini TTS voiceover audio (`H.264 1080p + AAC 48kHz`).
- **`/server/services/demoVideoService.ts`**: Streams the narrated 1080p MP4 (`GET /api/package/demo-video`) and synthesizes fresh on-demand voice-narrated 1080p MP4 exports (`POST /api/package/generate-narrated-video`) via `gemini-3.8-flash-lite-tts` (`v1beta`) + `ffmpeg` (`execFile`, zero shell invocation).
- **`/src/pages/DemoVideoPage.tsx` & `/src/components/DemoVideoStudioCard.tsx`** (accessible directly from the left sidebar **Demo Video** tab, inside **BRD / TRD / Manual**, and on **LoginPage**): Provides an inline 16:9 HTML5 video previewer, instant `.mp4` download with voiceover (`cliniq-ai-demo.mp4`), and on-demand Gemini TTS re-synthesis ready for Kaggle, YouTube, or Google Vids import.

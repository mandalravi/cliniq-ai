# Technical Requirements Document (TRD) — ClinIQ AI

**Document Version:** 2.0  
**Architecture Stack:** React 19 + TypeScript + Tailwind CSS v4 + Vite | Node.js Express + `@google/genai` | Firebase Auth + Cloud Firestore  
**AI Models:** `gemini-decision-1` (`v1beta`, zero output tokens) · `gemini-4-hydrogen` (`v1`, `ThinkingLevel.LOW`)

---

## 1. System Architecture Overview

```text
+-------------------------------------------------------------------+
|  Browser SPA (React 19, TypeScript, Tailwind CSS v4)              |
|  - Firebase Auth (Google Sign-In Popup, email_verified == true)   |
|  - Real-Time Firestore Listeners (workspace_users, admins,        |
|    access_invites, audit_logs, run_snapshots)                     |
|  - 6 Clinical QA Screens + Admin Console + Audit/Reports + Docs   |
+---------------------+-------------------------+-------------------+
                      |                         |
        Firebase SDK  |                         | HTTPS JSON + Bearer Token
        (Rules-Gated) |                         | (/api/* same-origin)
                      v                         v
+-------------------------------+   +-------------------------------+
| Cloud Firestore (Enterprise)  |   | Express Server (server.ts)    |
| - /workspace_users/{uid}      |   | - RS256 Firebase ID Token     |
| - /admins/{uid} (RBAC Truth)  |   |   Verifier (Google X.509)     |
| - /access_invites/{inviteId}  |   | - CSV Parser + HTTP 422 PII   |
| - /audit_logs/{logId} (RO/App)|   |   Header Blocklist Guardrail  |
| - /run_snapshots/{runId}      |   | - 8 Rules + 3 Anomaly Engines |
| - Hardened firestore.rules    |   | - SHA-256 Explanation Cache   |
+-------------------------------+   | - Citation Grounding Checker  |
                                    +---------------+---------------+
                                                    | Server-side GEMINI_API_KEY
                                                    v
                                    +-------------------------------+
                                    | Google Gemini 4 API           |
                                    | - gemini-decision-1 (v1beta)  |
                                    | - gemini-4-hydrogen (v1)      |
                                    +-------------------------------+
```

---

## 2. Authentication & Zero-Trust RBAC Design

### 2.1 Dual-Layer Identity Verification
1. **Frontend Identity**: Users sign in exclusively with Google via Firebase Authentication (`signInWithPopup`).
2. **Firestore RBAC Source of Truth**:
   - Client-editable profile fields are **never** trusted for authorization.
   - Elevated authority is stored in `/admins/{uid}`, writable **exclusively** by a verified `super_admin` (either the bootstrapped `super.admin@cliniq.trial` with `email_verified == true` or an existing `/admins/{uid}` document with `role == 'super_admin'`).
   - Regular `admin` users can approve/reject/suspend `reviewer` accounts (`existing().role == 'reviewer' && incoming().role == 'reviewer'`) but are blocked by Firestore Security Rules from touching `admin`/`super_admin` records or writing `/admins/{uid}`.
3. **Express Backend Token Exchange (`POST /api/auth/firebase-session`)**:
   - Once Firestore confirms `status === 'approved'`, the SPA sends the user's real Firebase ID Token (`await firebaseUser.getIdToken()`) to `POST /api/auth/firebase-session`.
   - `/server/services/firebaseTokenVerifier.ts` fetches Google's official public X.509 certificates (`https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com`) and cryptographically verifies the `RS256` signature, `aud`, `iss`, `exp`, `iat`, `sub`, and `email_verified === true` using Node's native `crypto.createVerify('RSA-SHA256')`.
   - On verification, the server issues an opaque 256-bit Bearer token held strictly in React memory (`never` stored in `localStorage` or `sessionStorage`).

---

## 3. Firestore Data Schema (`firebase-blueprint.json`)

| Collection Path | Primary Key | Key Fields | Access Policy Summary |
| :--- | :--- | :--- | :--- |
| `/workspace_users/{userId}` | Firebase `uid` | `uid`, `email`, `displayName`, `department`, `requestReason`, `role`, `status`, `approvedByUid`, `approvedByEmail`, `decisionNote`, `createdAt`, `updatedAt` | `get`: Owner or Admin. `list`: Own doc or Admin. `create`: Self (`reviewer`/`pending` only, unless bootstrap Super Admin). `update`: Tiered (Super Admin all; Admin reviewer-status only; Owner pending justification only). `delete`: `false`. |
| `/admins/{userId}` | Firebase `uid` | `uid`, `email`, `role` (`admin` \| `super_admin`), `grantedByUid`, `grantedByEmail`, `createdAt`, `updatedAt` | `get`: Owner or Admin. `list`: Super Admin only. `create`/`update`: Super Admin only. `delete`: Super Admin (excluding self). |
| `/access_invites/{inviteId}` | `INV-...` | `inviteId`, `email`, `assignedRole`, `department`, `note`, `status`, `createdByUid`, `createdByEmail`, `createdAt`, `updatedAt` | `get`/`list`/`create`/`update`: Admin & Super Admin only (only Super Admin may assign `assignedRole = 'admin'`). `delete`: `false`. |
| `/audit_logs/{logId}` | `LOG-...` | `logId`, `action`, `actorUid`, `actorEmail`, `actorRole`, `targetType`, `targetId`, `targetLabel`, `summary`, `metadataText`, `createdAt` | `get`/`list`: Admin (all) or Owner (`actorUid == auth.uid`). `create`: Verified user matching `actorUid`, `actorEmail`, `request.time`, and strict role-action parity. `update`/`delete`: **Always `false` (immutable)**. |
| `/run_snapshots/{runId}` | `RUN-...` | `runId`, `sourceLabel`, `createdByUid`, `createdByEmail`, counts (`subjects`, `labs`, `adverseEvents`, flags, review tallies), `executiveOverview`, `status`, `createdAt`, `updatedAt` | `get`/`list`: Admin or Creator. `create`: Approved user (`status == 'completed'`). `update`: Creator (tallies on non-archived runs) or Admin. `delete`: `false`. |

### 3.1 Security Rules Verification (Eight Pillars)
- Audited with `@firebase/eslint-plugin-security-rules` (`npx eslint firestore.rules` -> 0 errors).
- Enforces: global default-deny catch-all, strict `hasAll` + `hasOnly` key allowlists on every create/update, `isValidId()` regex validation on document IDs, mandatory `.size()` bounds on every string, server `request.time` enforcement on `createdAt`/`updatedAt`, PII isolation on `/workspace_users`, and role-action parity on `/audit_logs`.

---

## 4. Backend REST API & Detection Engine (`/api/*`)

| Endpoint | Method | Auth | Purpose |
| :--- | :--- | :--- | :--- |
| `/api/health` | `GET` | Public | Server liveness check. |
| `/api/auth/firebase-session` | `POST` | RS256 ID Token | Verifies Firebase Google ID token and issues Express Bearer token. |
| `/api/auth/logout` | `POST` | Bearer | Revokes in-memory Express Bearer token. |
| `/api/ingest/upload` | `POST` | Bearer | Validates CSV headers against PII blocklist (HTTP `422` on violation) and stages records. |
| `/api/ingest/sample` | `POST` | Bearer | Stages deterministic 60-subject / ~1,800-lab / 9-AE cohort with 12 planted ground-truth flags. |
| `/api/ingest/sample-csv/:table` | `GET` | Bearer | Streams downloadable sample CSVs (`subjects`, `labs`, `adverse_events`, `pii_test`). |
| `/api/runs` | `POST` | Bearer | Runs 8 deterministic rules + 3 anomaly detectors + `gemini-decision-1` gating + `gemini-4-hydrogen` explanations + citation validation + executive summary. |
| `/api/runs/:id/subjects/:subjectId/labs` | `GET` | Bearer | Returns longitudinal lab trajectory and concurrent AEs for `SubjectLabChart`. |
| `/api/findings/:id/review` | `POST` | Bearer | Records `Confirm` / `Dismiss` / `Needs follow-up` decision and recalculates KPIs. |
| `/api/runs/:id/report?format=csv\|json` | `GET` | Bearer | Exports formula-safe CSV or structured JSON review report. |

---

## 5. Gemini 4 Reasoning & Grounding Pipeline
- **Triage Gating (`gemini-decision-1` on `v1beta`)**: Calls `ai.decisions.create` with structured urgency rubric (`0` output tokens, ~150–250ms target latency) to prioritize immediate clinical review.
- **Structured Explanations (`gemini-4-hydrogen` on `v1`)**: Calls `ai.models.generateContent` with `ThinkingLevel.LOW` and strict JSON `responseSchema`. Disallowed legacy parameters (`temperature`, `topP`, `topK`, `thinkingBudget`) are never passed.
- **SHA-256 Deterministic Cache**: Hashes `{rule_id, severity, subject_id, evidence}` so identical findings reuse verified explanations without redundant API calls.
- **Numeric Citation Grounding Validator**: Extracts numeric values from generated summaries and verifies alignment against machine evidence rows; any ungrounded numeric figure triggers automatic substitution with `"Explanation unavailable — automated output failed evidence grounding check."`

---

## 6. Security, Privacy & Observability Controls
- **API Key Isolation**: `GEMINI_API_KEY` is read strictly on the Node.js Express server via `process.env`.
- **Formula-Safe Exports**: All CSV cells beginning with `=`, `+`, `-`, `@`, `\t`, or `\r` are prefixed with `'` before RFC-4180 quoting.
- **Structured INFO Logging**: All function invocations and GenAI calls (model, prompt, config, output, with inline data stripped) are logged via centralized loggers (`/server/utils/serverLogger.ts` and `/src/utils/logger.ts`).
- **Centralized Configuration**: All model IDs, PII headers, physiological bounds, and bootstrap governance constants reside in `/server/config/serverConfig.ts` and `/src/config/appConfig.ts`.

# Business Requirements Document (BRD) — ClinIQ AI

**Document Version:** 2.0  
**Product Name:** ClinIQ AI — Clinical Trial Data Quality & Governance Platform  
**Status:** Production Prototype (Synthetic Trial Data Only)  
**Compliance Notice:** *Concept prototype - synthetic data only. Not for clinical decision-making.*

---

## 1. Executive Summary
Clinical trials routinely ingest thousands of longitudinal laboratory records, subject enrollment logs, and adverse event (AE) tables from multiple investigative sites. Manual quality assurance (QA) reconciliation is slow, error-prone, and difficult to audit. **ClinIQ AI** accelerates clinical trial data review by combining deterministic protocol rules, statistical and cross-signal anomaly detection, and evidence-grounded Gemini 4 explanations inside a governed, role-based workspace where every user login, approval, clinical review decision, and report pull is recorded in an immutable audit trail.

---

## 2. Business Objectives
1. **Zero-Trust Workspace Access Governance**: Ensure only authorized clinical personnel enter the workspace by enforcing a two-tier approval workflow operated by **Super Admins** and **Admins** on top of verified Google Sign-In.
2. **Proactive PII Prevention**: Block accidental ingestion of direct patient identifiers (`name`, `dob`, `phone`, `email`, `address`, `ssn`, `mrn`) with an immediate HTTP `422` rejection prior to staging.
3. **Explainable Clinical Data Quality Detection**: Detect 100% of protocol rule violations, statistical outliers, and multi-table cross-signal safety patterns (such as rising ALT paired with a drug-related hepatic AE) with transparent machine evidence and grounded plain-English explanations.
4. **Human-in-the-Loop Accountability**: Mandate human QA sign-off (`Confirm`, `Dismiss`, `Needs follow-up` + justification note) on every finding and log all administrative and clinical actions to an append-only audit ledger.
5. **On-Demand Pullable Governance & QA Reports**: Enable authorized reviewers and administrators to pull formula-safe CSV, structured JSON, and print-ready PDF dossiers covering user access rosters, immutable audit logs, and clinical trial quality runs.

---

## 3. Stakeholder Personas & RBAC Matrix

| Persona / Role | Primary Responsibilities | Allowed Workspace Capabilities | Restricted Capabilities |
| :--- | :--- | :--- | :--- |
| **Super Admin** (`super_admin`) | Overall workspace owner (initial bootstrap: `super.admin@cliniq.trial`). | Full clinical QA workspace; approve, reject, suspend, or reactivate any user; **promote/demote users between Reviewer, Admin, and Super Admin**; issue Reviewer & Admin invites; view full audit trail; pull all governance & clinical reports. | Cannot alter or delete immutable `audit_logs` records; cannot delete own active Super Admin grant. |
| **Admin** (`admin`) | Delegated clinical operations lead appointed by a Super Admin. | Full clinical QA workspace; approve, reject, suspend, or reactivate **Clinical Reviewer** accounts; issue Reviewer pre-approved invites; view full workspace audit trail; pull all governance & clinical reports. | Cannot modify `admin` or `super_admin` accounts; cannot promote users to `admin` or `super_admin`; cannot modify `/admins` privilege grants; cannot alter/delete audit logs. |
| **Clinical Reviewer** (`reviewer`) | Clinical Data Manager, QA Analyst, or Medical Monitor. | Once `status = approved`: upload CSVs, run synthetic/custom analysis, triage findings, inspect longitudinal lab trajectories, submit human review decisions, pull own clinical QA reports and own audit activity. | Cannot access workspace while `pending`, `rejected`, or `suspended`; cannot view other users' PII profiles; cannot approve users or change roles. |
| **Pending / Unapproved User** (`pending`) | Newly signed-in user awaiting Admin/Super Admin review. | Submit or update department and access justification request; view real-time approval status. | Blocked from all clinical data upload, analysis, dashboard, and report routes until approved. |

---

## 4. Functional Requirements

### 4.1 Identity, Onboarding & Approval Workflow
- **FR-01 (Verified Google Sign-In)**: Users authenticate via Firebase Google Sign-In (`email_verified == true` enforced).
- **FR-02 (Super Admin Bootstrap)**: The designated Super Admin email (`super.admin@cliniq.trial`) is automatically provisioned as an approved `super_admin` on first sign-in.
- **FR-03 (Access Request Queue)**: All other first-time users automatically enter `status = pending` with `role = reviewer` and submit their clinical department and justification reason.
- **FR-04 (Real-Time Unlock)**: When an Admin or Super Admin approves a pending user, the waiting user's browser automatically unlocks into the clinical workspace via real-time Firestore subscription without manual page refresh.
- **FR-05 (Role Delegation & Revocation)**: Super Admins can promote an approved Reviewer to `Admin` (or `Super Admin`), demote an `Admin` back to `Reviewer`, or suspend any account with an audit note.
- **FR-06 (Pre-Approved Invitations)**: Admins (`reviewer`) and Super Admins (`reviewer` or `admin`) can register pre-approved email invitations so incoming access requests display an immediate match indicator.

### 4.2 Clinical Trial Data Ingestion & Detection
- **FR-07 (Three-Table CSV Upload & Sample Cohort)**: Support drag-and-drop CSV upload (`subjects.csv`, `labs.csv`, `adverse_events.csv`) plus a one-click 60-subject synthetic clinical trial cohort (`PT-1001`–`PT-1060`, ~1,800 labs, 9 adverse events, 12 planted ground-truth flags).
- **FR-08 (HTTP 422 PII Guardrail)**: Reject any CSV upload containing forbidden direct identifier columns (`name`, `dob`, `phone`, `email`, `address`, `ssn`, `mrn`) before staging.
- **FR-09 (Deterministic & Statistical Detection)**: Execute 8 deterministic protocol rules (missing required fields, duplicates, implausible values, unit mismatches, missing visits, AE date order, pre-enrollment events, serious-vs-mild inconsistencies) and 3 statistical/cross-signal detectors (robust outlier, consecutive rising trend, hepatic cross-signal correlation).

### 4.3 Grounded AI Reasoning & Human Review
- **FR-10 (Fast Triage Gating & Grounded Explanations)**: Score urgency via `gemini-decision-1` (`0` output tokens) and generate structured JSON explanations via `gemini-4-hydrogen` backed by SHA-256 caching and strict numeric citation verification.
- **FR-11 (Mandatory AI Transparency)**: Display `"AI-generated - verify with a domain expert"` on every explanation card and executive run summary; substitute a safe fallback message if any output fails evidence grounding.
- **FR-12 (Human-in-the-Loop Sign-Off)**: Record `Confirm`, `Dismiss`, or `Needs follow-up` decisions with justification notes and immediately refresh dashboard KPIs and persisted Firestore run snapshots.

### 4.4 Audit Trail & Pullable Governance Reports
- **FR-13 (Immutable Audit Ledger)**: Record every `USER_SIGN_IN`, `ACCESS_REQUESTED`, `USER_APPROVED`, `USER_REJECTED`, `USER_SUSPENDED`, `USER_REACTIVATED`, `ROLE_CHANGED`, `INVITE_CREATED`, `INVITE_REVOKED`, `ANALYSIS_RUN_COMPLETED`, `FINDING_REVIEWED`, and `REPORT_PULLED` event with server timestamps; prohibit edits and deletions permanently.
- **FR-14 (Pullable Reports)**: Provide one-click CSV (formula-safe), JSON, and printable PDF downloads for:
  1. **User Access & RBAC Roster Report**
  2. **Immutable Audit Trail Report**
  3. **Clinical Quality Run History & Findings Sign-Off Report**
- **FR-15 (Audited Report Pulls)**: Automatically append a `REPORT_PULLED` event to the immutable audit trail whenever any governance report is exported.

---

## 5. Success Metrics & Acceptance Criteria
- **Zero Unauthorized Workspace Access**: 100% of non-approved users are blocked at both UI gate and Firestore Security Rules layers.
- **100% Ground-Truth Recall**: All 12 planted synthetic clinical flags (`4 High`, `5 Medium`, `3 Low`) are surfaced with exact source rows.
- **Zero Ungrounded Numeric Claims**: Citation validator verifies numeric claims against machine evidence before rendering.
- **Complete Governance Traceability**: Every approval, role change, clinical decision, and report download appears instantaneously in the Audit Trail and exportable CSV/JSON reports.

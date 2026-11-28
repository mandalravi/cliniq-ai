# End User Manual — ClinIQ AI Clinical Trial Data Quality Platform

**Document Version:** 2.0  
**Audience:** Super Admins, Workspace Admins, Clinical QA Reviewers, and Medical Monitors  
**Important Notice:** *Concept prototype - synthetic data only. Not for clinical decision-making.*

---

## 1. Getting Started & Signing In

### 1.1 First-Time Sign-In (Super Admin)
1. Open **ClinIQ AI** in your browser.
2. Click **Sign in with Google** and select the designated Super Admin Google account (`super.admin@cliniq.trial`).
3. On first login, ClinIQ AI automatically bootstraps your **Super Admin** profile, registers your privilege grant, logs your sign-in to the Audit Trail, and opens the full workspace immediately.

### 1.2 First-Time Sign-In (New Reviewer or Team Member)
1. Click **Sign in with Google** using your verified Google account.
2. Because workspace access is approval-gated, you will see the **Workspace Access Request** screen (`Status: Pending Approval`).
3. Enter your **Display Name**, **Clinical Department / Trial Site** (for example, *Phase III Hepatology QA — Site 04*), and a brief **Access Justification**, then click **Submit Access Request**.
4. Keep the page open or return later — the moment an **Admin** or **Super Admin** approves your request, your workspace unlocks automatically in real time.

---

## 2. Admin & Super Admin Guide: Approving Users & Managing Roles

Open **Admin & Approvals** in the left navigation rail (visible only to `Admin` and `Super Admin` users).

### 2.1 Reviewing Pending Access Requests
1. Filter the **Workspace User Directory** by **Pending** (a live counter appears in the sidebar whenever requests are waiting).
2. Inspect the requester's verified email, department, and justification. If the email matches an active pre-approved invite, a **Pre-Approved Invite Match** indicator appears.
3. Click **Review / Manage** on the user row to open the inline governance controls:
   - Enter an optional **Governance Decision Note** (e.g., *"Verified against Study CLQ-2026 delegation log"*).
   - Click **Approve** to grant immediate workspace access, or **Reject** to deny access with an explanation visible to the requester.

### 2.2 Managing Roles (Super Admin Only)
- **Promote Reviewer to Admin**: Select a user, change their role dropdown to **Admin**, enter a governance note, and click **Save Role & Status**. They immediately gain access to the **Admin & Approvals** console to approve Reviewers.
- **Promote to Super Admin**: Select **Super Admin** to grant full privilege-delegation authority.
- **Demote or Suspend**: Change an Admin back to **Clinical Reviewer**, or click **Suspend** to revoke workspace entry immediately. Every action is permanently logged in the Audit Trail.

### 2.3 Creating Pre-Approved Email Invitations
1. In the **Pre-Approved Invites** panel on the Admin & Approvals page, enter a colleague's work email, select the intended role (**Clinical Reviewer** for Admins/Super Admins; **Admin** for Super Admins only), add department and note, and click **Create Pre-Approved Invite**.
2. Share the ClinIQ AI URL with your colleague. Once they sign in with Google, their pending entry is flagged as a verified invite match for one-click approval.

---

## 3. Clinical Reviewer Workflow: Uploading Data & Triaging Flags

### 3.1 Running an Analysis (Upload & Ingest)
- **Quick Start (Recommended for Demos)**: Click **Use sample dataset & run analysis** to stage the 60-subject synthetic trial benchmark (`PT-1001`–`PT-1060`, ~1,800 labs, 9 adverse events, 12 planted ground-truth flags) and run the complete detection + Gemini 4 pipeline.
- **Custom Trial CSVs**: Drag and drop `subjects.csv`, `labs.csv`, and `adverse_events.csv` into the three dropzones (you can download template sample CSVs directly below each box), then click **Validate PII & run analysis on uploaded CSVs**.
- **Testing the PII Guardrail**: Click **Test PII Guardrail (HTTP 422)** to confirm that uploading forbidden direct identifier columns (`name`, `dob`, `phone`, `email`, `address`, `ssn`, `mrn`) is immediately blocked with a red HTTP `422` alert and zero rows persisted.

### 3.2 Quality Dashboard & Findings Queue
- **Quality Dashboard**: Review the 4 executive KPI tiles (`Potential flags`, `High priority`, `For review`, `Reviewed progress`), click any **Quality Category** bar to filter the queue, read the **Executive Quality Summary** (labeled *"AI-generated - verify with a domain expert"*), or click any **High-Priority** spotlight item (such as `PT-1048` cross-signal hepatic correlation).
- **Findings Queue**: Search by Subject ID (e.g. `PT-1048`), Rule ID, or evidence text; filter by Severity, Category, or Review Status; and sort by Severity, Subject, Category, or `gemini-decision-1` Urgency Score.

### 3.3 Inspecting Evidence & Recording Human Decisions (Finding Detail Drawer)
1. Click any finding row to open the right-hand **Finding Detail Drawer**.
2. Inspect the **Longitudinal Lab Trajectory Chart** (Weeks 0–12 + concurrent Adverse Events), the **Grounded AI Explanation** (including citation verification status, confidence, suggested next checks, and `gemini-decision-1` urgency score), and the **Machine Evidence Table** with exact CSV `source_row` numbers.
3. Under **Human Reviewer Decision**, choose **Confirm**, **Dismiss**, or **Needs follow-up**, add a clinical QA note, and click **Save Review Decision**.
4. Your decision is immediately reflected in the Audit Trail, Dashboard KPIs, Findings Queue, persisted Firestore Run Snapshot, and Printable Review Report.

---

## 4. Pulling Governance Reports & Inspecting the Audit Trail

Open **Audit & Pull Reports** in the left sidebar:
1. **Pull Governance Reports (One-Click CSV or JSON)**:
   - **User Access & RBAC Roster Report** *(Admins & Super Admins)*: Exports every user, role, approval status, approver email, decision note, and timestamps.
   - **Immutable Audit Trail Report**: Exports the currently filtered or full chronological ledger of logins, approvals, role changes, runs, finding reviews, and report pulls.
   - **Clinical Quality Run History Report**: Exports all persisted analysis run snapshots, flag severities, and human review progress tallies.
   - *Note*: Every governance report export automatically writes a `REPORT_PULLED` entry into the immutable Audit Trail.
2. **Pull Detailed Clinical Finding Report**: Open **Review Report** in the sidebar (or click **Export CSV** in the top header bar) to download finding-by-finding CSV/JSON dossiers or click **Print Report** to save as PDF.
3. **Audit Trail Explorer**: Filter entries by **Action Type**, **Actor Role**, or free-text search (email, run ID, finding ID). Audit records are append-only and cannot be edited or deleted by any user, including Super Admins.

---

## 5. Sharing BRD, TRD & End User Manual
Open **Governance Docs** in the left sidebar to read, search, **Copy Markdown**, **Download `.md`**, or **Print / Save as PDF** the complete:
- **Business Requirements Document (BRD)**
- **Technical Requirements Document (TRD)**
- **End User Manual**
- Plus the original **Architecture & Project Structure** reference explorer.

---

## 6. Troubleshooting & FAQ
- **My account shows "Pending Approval" after Google Sign-In**: Submit your department and justification on the access request card and ask your workspace Admin or Super Admin to approve your email in **Admin & Approvals**.
- **Google Sign-In popup was blocked**: Allow popups for the ClinIQ AI app URL in your browser and click **Sign in with Google** again.
- **My CSV upload failed with HTTP 422**: One or more uploaded CSV headers contained a direct identifier column (`name`, `dob`, `phone`, `email`, `address`, `ssn`, `mrn`). De-identify the table and remove those columns before re-uploading.
- **I am an Admin and cannot promote another Admin**: By security design, only a **Super Admin** can promote or demote `Admin` and `Super Admin` privileges.

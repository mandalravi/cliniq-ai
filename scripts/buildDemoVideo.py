#!/usr/bin/env python3
"""
Generates 6 crisp 1920x1080 clinical-grade storyboard/product UI slides for ClinIQ AI
and compiles them with FFmpeg crossfade transitions into public/demo/cliniq-ai-demo.mp4.
"""

import os
import subprocess

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DEMO_DIR = os.path.join(ROOT, "public", "demo")
SLIDES_DIR = os.path.join(DEMO_DIR, "slides")
os.makedirs(SLIDES_DIR, exist_ok=True)


def run_convert(args, out_path):
    cmd = ["convert", "-size", "1920x1080", "xc:#F8FAFC", *args, out_path]
    subprocess.run(cmd, check=True)


def base_chrome(slide_num, section_tag, headline, subhead):
    return [
        # Top clinical prototype guardrail bar
        "-fill", "#0F172A", "-draw", "rectangle 0,0 1920,54",
        "-font", "DejaVu-Sans", "-pointsize", "20", "-fill", "#E2E8F0",
        "-annotate", "+64+35", "Concept prototype - synthetic data only. Not for clinical decision-making.",
        "-font", "DejaVu-Sans-Mono", "-pointsize", "18", "-fill", "#5EEAD4",
        "-annotate", "+1650+35", f"SCENE 0{slide_num} / 06",
        # Left Teal brand accent bar + header
        "-fill", "#0D9488", "-draw", "rectangle 72,110 82,216",
        "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "22", "-fill", "#0D9488",
        "-annotate", "+108+134", section_tag,
        "-font", "DejaVu-Sans-Bold", "-pointsize", "46", "-fill", "#0F172A",
        "-annotate", "+108+188", headline,
        "-font", "DejaVu-Sans", "-pointsize", "24", "-fill", "#475569",
        "-annotate", "+108+232", subhead,
        # Footer
        "-fill", "#E2E8F0", "-draw", "rectangle 72,1004 1848,1006",
        "-font", "DejaVu-Sans-Bold", "-pointsize", "20", "-fill", "#0F172A",
        "-annotate", "+72+1045", "ClinIQ AI",
        "-font", "DejaVu-Sans", "-pointsize", "18", "-fill", "#64748B",
        "-annotate", "+195+1045", "Explainable Clinical Trial Data Quality · Trial Workbench · RBAC Governance",
        "-font", "DejaVu-Sans-Mono", "-pointsize", "18", "-fill", "#0D9488",
        "-annotate", "+1420+1045", "Gemini 4 Sprints · Health Track",
    ]


def card(x1, y1, x2, y2, fill="#FFFFFF", stroke="#CBD5E1"):
    return [
        "-fill", fill, "-stroke", stroke, "-strokewidth", "2",
        "-draw", f"roundrectangle {x1},{y1} {x2},{y2} 14,14",
        "-stroke", "none",
    ]


# Slide 1: Hero & Value Proposition
s1 = base_chrome(
    1,
    "CLINIQ AI  ·  GEMINI 4 + FIREBASE",
    "Explainable Clinical Trial Data Quality",
    "Automate EDC & central lab QA before database lock—with zero PII leakage and human-in-the-loop auditability.",
) + card(72, 290, 1848, 955, fill="#0F172A", stroke="#1E293B") + [
    "-fill", "#0D9488", "-draw", "roundrectangle 120,340 430,384 8,8",
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "20", "-fill", "#FFFFFF",
    "-annotate", "+142+369", "HEALTH TRACK SHOWCASE",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "52", "-fill", "#FFFFFF",
    "-annotate", "+120+468", "From Messy Trial Exports to Audit-Ready Review",
    "-font", "DejaVu-Sans", "-pointsize", "26", "-fill", "#CBD5E1",
    "-annotate", "+120+522", "Deterministic protocol rules + statistical anomalies + calibrated Gemini 4 reasoning.",
] + card(120, 595, 650, 895, fill="#1E293B", stroke="#334155") + [
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "22", "-fill", "#5EEAD4",
    "-annotate", "+150+648", "01  HYBRID QUALITY ENGINE",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "28", "-fill", "#FFFFFF",
    "-annotate", "+150+700", "8 Rules + 3 Anomalies",
    "-font", "DejaVu-Sans", "-pointsize", "20", "-fill", "#94A3B8",
    "-annotate", "+150+750", "Modified Z-score, IQR bounds,",
    "-annotate", "+150+782", "unit mismatches, AE date inversions,",
    "-annotate", "+150+814", "& cross-signal hepatic trends.",
] + card(688, 595, 1228, 895, fill="#1E293B", stroke="#334155") + [
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "22", "-fill", "#5EEAD4",
    "-annotate", "+718+648", "02  GEMINI 4 PIPELINE",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "28", "-fill", "#FFFFFF",
    "-annotate", "+718+700", "Triage + Cited Reasoning",
    "-font", "DejaVu-Sans", "-pointsize", "20", "-fill", "#94A3B8",
    "-annotate", "+718+750", "gemini-decision-1 priority gating,",
    "-annotate", "+718+782", "gemini-4-hydrogen grounded JSON,",
    "-annotate", "+718+814", "& zero-hallucination citation check.",
] + card(1266, 595, 1800, 895, fill="#1E293B", stroke="#334155") + [
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "22", "-fill", "#5EEAD4",
    "-annotate", "+1296+648", "03  TRIAL WORKBENCH",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "28", "-fill", "#FFFFFF",
    "-annotate", "+1296+700", "4 Synthetic Artifacts",
    "-font", "DejaVu-Sans", "-pointsize", "20", "-fill", "#94A3B8",
    "-annotate", "+1296+750", "Full Protocol, CDASH eCRF tester,",
    "-annotate", "+1296+782", "EDC Casebooks & Data Queries,",
    "-annotate", "+1296+814", "& Central Lab reconciliation.",
]
run_convert(s1, os.path.join(SLIDES_DIR, "slide-1.png"))


# Slide 2: Two-Tier RBAC Governance Gate
s2 = base_chrome(
    2,
    "SECURITY  ·  TWO-TIER RBAC APPROVAL GATE",
    "Verified Firebase Auth & Admin Approval Gate",
    "Unapproved users stay isolated in real time until a Super Admin or Admin grants workspace access.",
) + card(72, 290, 930, 940) + [
    "-font", "DejaVu-Sans-Bold", "-pointsize", "28", "-fill", "#0F172A",
    "-annotate", "+112+352", "Two-Tier Role & Access Architecture",
    "-fill", "#0F172A", "-draw", "roundrectangle 112,395 890,515 10,10",
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "20", "-fill", "#5EEAD4",
    "-annotate", "+140+435", "SUPER ADMIN  ·  super.admin@cliniq.trial",
    "-font", "DejaVu-Sans", "-pointsize", "19", "-fill", "#E2E8F0",
    "-annotate", "+140+475", "Controls /admins/{uid} grants, promotes Admins & approves users.",
    "-fill", "#F1F5F9", "-draw", "roundrectangle 112,540 890,660 10,10",
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "20", "-fill", "#0D9488",
    "-annotate", "+140+580", "ADMIN  ·  Workspace Approver",
    "-font", "DejaVu-Sans", "-pointsize", "20", "-fill", "#334155",
    "-annotate", "+140+620", "Approves/suspends Reviewers, issues email invites, pulls all reports.",
    "-fill", "#F8FAFC", "-stroke", "#CBD5E1", "-strokewidth", "1",
    "-draw", "roundrectangle 112,685 890,805 10,10", "-stroke", "none",
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "20", "-fill", "#2563EB",
    "-annotate", "+140+725", "CLINICAL REVIEWER  ·  Approved QA",
    "-font", "DejaVu-Sans", "-pointsize", "20", "-fill", "#334155",
    "-annotate", "+140+765", "Runs quality pipeline, reviews findings, uses Workbench & pulls own logs.",
    "-font", "DejaVu-Sans-Mono", "-pointsize", "18", "-fill", "#64748B",
    "-annotate", "+112+865", "Express Backend: RS256 Firebase ID Token verification -> Bearer session",
    "-annotate", "+112+900", "Firestore Rules: Eight Pillars hardened (0 eslint security-rules errors)",
] + card(970, 290, 1848, 940) + [
    "-font", "DejaVu-Sans-Bold", "-pointsize", "28", "-fill", "#0F172A",
    "-annotate", "+1010+352", "Admin & Approvals Queue (Live Sync)",
    "-fill", "#FEF3C7", "-draw", "roundrectangle 1010,395 1808,525 10,10",
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "19", "-fill", "#B45309",
    "-annotate", "+1036+435", "PENDING REQUEST  ·  dr.rao@clinical.org",
    "-font", "DejaVu-Sans", "-pointsize", "19", "-fill", "#78350F",
    "-annotate", "+1036+470", "Dept: Hepatology Safety · Waiting real-time unlock",
    "-fill", "#0D9488", "-draw", "roundrectangle 1620,442 1782,492 8,8",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "19", "-fill", "#FFFFFF",
    "-annotate", "+1658+474", "Approve",
    "-fill", "#ECFDF5", "-draw", "roundrectangle 1010,555 1808,685 10,10",
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "19", "-fill", "#047857",
    "-annotate", "+1036+595", "APPROVED  ·  qa.lead@cliniq.trial  (Admin)",
    "-font", "DejaVu-Sans", "-pointsize", "19", "-fill", "#065F46",
    "-annotate", "+1036+630", "Verified in /admins/{uid} · Active Bearer session",
    "-fill", "#F8FAFC", "-stroke", "#E2E8F0", "-strokewidth", "1",
    "-draw", "roundrectangle 1010,720 1808,900 10,10", "-stroke", "none",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "21", "-fill", "#0F172A",
    "-annotate", "+1036+765", "Pre-Approved Invites & Audit Guarantee",
    "-font", "DejaVu-Sans", "-pointsize", "19", "-fill", "#475569",
    "-annotate", "+1036+805", "Every approval, rejection, suspension, and role change writes",
    "-annotate", "+1036+838", "an immutable record to /audit_logs/{logId} with serverTimestamp().",
]
run_convert(s2, os.path.join(SLIDES_DIR, "slide-2.png"))


# Slide 3: 4-Artifact Trial Data Workbench
s3 = base_chrome(
    3,
    "TRIAL DATA WORKBENCH  ·  3 THERAPEUTIC TEMPLATES",
    "Seeded Dummy Data Generator & 4 Interconnected Artifacts",
    "Switch between Hepatology (CLQ-HEP-301), Oncology (CLQ-ONC-204), & Cardiology (CLQ-CVM-309) with PRNG seeds.",
) + card(72, 290, 930, 595) + [
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "20", "-fill", "#0D9488",
    "-annotate", "+106+340", "ARTIFACT 01  ·  CLINICAL TRIAL PROTOCOL",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "26", "-fill", "#0F172A",
    "-annotate", "+106+384", "Synopsis, Eligibility, SoA & Stopping Rules",
    "-font", "DejaVu-Sans", "-pointsize", "19", "-fill", "#475569",
    "-annotate", "+106+428", "• 7-visit Schedule of Assessments matrix (Screen -> Follow-Up)",
    "-annotate", "+106+462", "• Safety stopping rules (Hy's Law, Grade 4 Cytopenia, Hyperkalemia)",
    "-annotate", "+106+496", "• Configurable 10–120 subjects, 0%–35% discrepancy injection",
    "-annotate", "+106+530", "• Instant Markdown (.md) & Complete Bundle (.json) export",
] + card(970, 290, 1848, 595) + [
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "20", "-fill", "#0D9488",
    "-annotate", "+1004+340", "ARTIFACT 02  ·  CDASH eCRF SPEC & LIVE TESTER",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "26", "-fill", "#0F172A",
    "-annotate", "+1004+384", "23 CDASH Variables & 10 Live Edit Checks",
    "-fill", "#FEF2F2", "-stroke", "#FECACA", "-strokewidth", "2",
    "-draw", "roundrectangle 1004,415 1812,555 10,10", "-stroke", "none",
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "19", "-fill", "#DC2626",
    "-annotate", "+1028+455", "HARD STOP  ·  EC-VS-01 (SYSBP / DIABP)",
    "-font", "DejaVu-Sans", "-pointsize", "19", "-fill", "#7F1D1D",
    "-annotate", "+1028+492", "BP inversion detected: SYSBP (76) must exceed DIABP (124).",
    "-annotate", "+1028+525", "Includes one-click 'Load Failing Sample' & 'Load Clean Sample'.",
] + card(72, 630, 930, 945) + [
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "20", "-fill", "#0D9488",
    "-annotate", "+106+680", "ARTIFACT 03  ·  EDC DOMAINS & CASEBOOKS",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "26", "-fill", "#0F172A",
    "-annotate", "+106+724", "DM, VS, AE, EX, LB + Interactive Data Queries",
    "-font", "DejaVu-Sans", "-pointsize", "19", "-fill", "#475569",
    "-annotate", "+106+768", "• Click any Subject ID (e.g. PT-2001) to open slide-over Casebook",
    "-annotate", "+106+802", "• Answer & close queries live with site coordinator notes",
    "-annotate", "+106+836", "• One-click 'Run Cohort in ClinIQ AI Analyzer' bridge",
] + card(970, 630, 1848, 945) + [
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "20", "-fill", "#0D9488",
    "-annotate", "+1004+680", "ARTIFACT 04  ·  CENTRAL LAB RECONCILIATION",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "26", "-fill", "#0F172A",
    "-annotate", "+1004+724", "Side-by-Side EDC vs. Vendor Lab Diff Engine",
    "-font", "DejaVu-Sans", "-pointsize", "19", "-fill", "#475569",
    "-annotate", "+1004+768", "• Detects Value, Unit, & Date Mismatches + Missing Records",
    "-annotate", "+1004+802", "• Raw GlobalCentral BioLabs LOINC & Accession transfer view",
    "-annotate", "+1004+836", "• Raise linked EDC Queries or Mark Reconciled in 1 click",
]
run_convert(s3, os.path.join(SLIDES_DIR, "slide-3.png"))


# Slide 4: Zero-PII Guardrail HTTP 422
s4 = base_chrome(
    4,
    "PRIVACY GUARDRAIL  ·  HTTP 422 PRE-INGESTION BLOCK",
    "Zero-PII Ingestion Enforcement Before Staging",
    "Direct personal identifiers are rejected immediately with structured column diagnostics; clean clinical schemas pass.",
) + card(72, 290, 1848, 600, fill="#FEF2F2", stroke="#FCA5A5") + [
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "26", "-fill", "#DC2626",
    "-annotate", "+120+352", "HTTP 422 UNPROCESSABLE ENTITY  ·  PII_COLUMN_REJECTED",
    "-font", "DejaVu-Sans", "-pointsize", "24", "-fill", "#7F1D1D",
    "-annotate", "+120+406", "Forbidden direct identifier columns detected before any rows were staged or persisted:",
    "-fill", "#FFFFFF", "-stroke", "#FECACA", "-strokewidth", "2",
    "-draw", "roundrectangle 120,442 1800,552 10,10", "-stroke", "none",
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "24", "-fill", "#991B1B",
    "-annotate", "+152+492", "subjects.csv  ->  [ name, dob ]   (Also blocks: phone, email, address, ssn, mrn, patient_name)",
    "-font", "DejaVu-Sans", "-pointsize", "20", "-fill", "#B91C1C",
    "-annotate", "+152+530", "Action: Remove direct identifiers and upload de-identified clinical tables only.",
] + card(72, 635, 930, 945) + [
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "20", "-fill", "#0D9488",
    "-annotate", "+112+690", "CLINICAL SCHEMA ALLOW-LIST",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "26", "-fill", "#0F172A",
    "-annotate", "+112+736", "Zero False Positives on Labs",
    "-font", "DejaVu-Sans", "-pointsize", "20", "-fill", "#475569",
    "-annotate", "+112+786", "Legitimate protocol headers such as test_name,",
    "-annotate", "+112+820", "lab_name, site_name, and study_name are explicitly",
    "-annotate", "+112+854", "whitelisted while personal names stay blocked.",
] + card(970, 635, 1848, 945) + [
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "20", "-fill", "#0D9488",
    "-annotate", "+1010+690", "4-STEP QUALITY PIPELINE",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "26", "-fill", "#0F172A",
    "-annotate", "+1010+736", "60-Subject Benchmark & Custom CSVs",
    "-font", "DejaVu-Sans", "-pointsize", "20", "-fill", "#475569",
    "-annotate", "+1010+786", "1. Stage CSVs & enforce HTTP 422 PII blocklist",
    "-annotate", "+1010+820", "2. Execute 8 deterministic rules + 3 anomaly detectors",
    "-annotate", "+1010+854", "3. Triage with gemini-decision-1 & explain with gemini-4-hydrogen",
]
run_convert(s4, os.path.join(SLIDES_DIR, "slide-4.png"))


# Slide 5: Hybrid Detection + Gemini 4 Review
s5 = base_chrome(
    5,
    "EVIDENCE-GROUNDED AI  ·  GEMINI-DECISION-1 + GEMINI-4-HYDROGEN",
    "Longitudinal Anomalies, Cited Reasoning & Human Sign-Off",
    "Every AI-generated clinical explanation is programmatically verified against source rows before display.",
) + card(72, 290, 485, 455) + [
    "-font", "DejaVu-Sans-Mono", "-pointsize", "17", "-fill", "#64748B", "-annotate", "+104+338", "POTENTIAL FLAGS",
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "48", "-fill", "#0F172A", "-annotate", "+104+412", "12",
] + card(515, 290, 928, 455) + [
    "-font", "DejaVu-Sans-Mono", "-pointsize", "17", "-fill", "#64748B", "-annotate", "+547+338", "HIGH PRIORITY",
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "48", "-fill", "#DC2626", "-annotate", "+547+412", "4",
] + card(958, 290, 1371, 455) + [
    "-font", "DejaVu-Sans-Mono", "-pointsize", "17", "-fill", "#64748B", "-annotate", "+990+338", "REVIEWED",
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "48", "-fill", "#0D9488", "-annotate", "+990+412", "12/12",
] + card(1401, 290, 1848, 455) + [
    "-font", "DejaVu-Sans-Mono", "-pointsize", "17", "-fill", "#64748B", "-annotate", "+1433+338", "SHA-256 CACHE",
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "48", "-fill", "#2563EB", "-annotate", "+1433+412", "HIT",
] + card(72, 490, 980, 945) + [
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "20", "-fill", "#DC2626",
    "-annotate", "+110+544", "FINDING DETAIL  ·  PT-1048  (Cross-Signal Hepatic Rise)",
    "-font", "DejaVu-Sans", "-pointsize", "20", "-fill", "#334155",
    "-annotate", "+110+588", "AI-generated - verify with a domain expert",
    "-fill", "#F8FAFC", "-stroke", "#E2E8F0", "-strokewidth", "1",
    "-draw", "roundrectangle 110,618 940,830 10,10", "-stroke", "none",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "20", "-fill", "#0F172A",
    "-annotate", "+136+658", "Subject Lab Trajectory (ALT U/L · Weeks 0 -> 12)",
    # Simple trajectory polyline inside chart box
    "-stroke", "#0D9488", "-strokewidth", "5", "-fill", "none",
    "-draw", "polyline 155,790 325,770 500,735 675,685 875,642", "-stroke", "none",
    "-fill", "#DC2626",
    "-draw", "circle 875,642 883,642",
    "-font", "DejaVu-Sans-Mono", "-pointsize", "17", "-fill", "#475569",
    "-annotate", "+145+815", "Wk0: 36 U/L      Wk2: 52      Wk4: 98      Wk8: 164      Wk12: 248 U/L",
    "-font", "DejaVu-Sans", "-pointsize", "19", "-fill", "#0F172A",
    "-annotate", "+110+885", "Human Review: Confirm / Dismiss / Needs follow-up + Note",
] + card(1015, 490, 1848, 945) + [
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "20", "-fill", "#0D9488",
    "-annotate", "+1052+544", "CITATION VALIDATOR  ·  ZERO HALLUCINATIONS",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "24", "-fill", "#0F172A",
    "-annotate", "+1052+592", "Grounded Evidence Chain",
    "-font", "DejaVu-Sans", "-pointsize", "20", "-fill", "#334155",
    "-annotate", "+1052+642", "• gemini-decision-1 scores clinical triage priority",
    "-annotate", "+1052+678", "• gemini-4-hydrogen outputs schema-validated JSON",
    "-annotate", "+1052+714", "• Every cited number & subject row is cross-checked",
    "-annotate", "+1052+750", "  against raw staged records before rendering",
    "-fill", "#ECFDF5", "-draw", "roundrectangle 1052,788 1810,905 10,10",
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "19", "-fill", "#047857",
    "-annotate", "+1080+832", "STATUS: CONFIRMED BY REVIEWER",
    "-font", "DejaVu-Sans", "-pointsize", "18", "-fill", "#065F46",
    "-annotate", "+1080+868", "Synced to Firestore /run_snapshots & /audit_logs",
]
run_convert(s5, os.path.join(SLIDES_DIR, "slide-5.png"))


# Slide 6: Audit Trail, Docs & Local Desktop .zip
s6 = base_chrome(
    6,
    "GOVERNANCE & PORTABILITY  ·  AUDIT + DOCS + DESKTOP .ZIP",
    "Immutable Audit Trail, Stakeholder Docs & Local Package",
    "Full regulatory traceability plus instant local desktop execution via cliniq-ai-desktop-package.zip.",
) + card(72, 290, 930, 940) + [
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "20", "-fill", "#0D9488",
    "-annotate", "+110+346", "APPEND-ONLY FIRESTORE LEDGER (/audit_logs)",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "26", "-fill", "#0F172A",
    "-annotate", "+110+390", "Chronological Traceability",
    "-font", "DejaVu-Sans-Mono", "-pointsize", "18", "-fill", "#334155",
    "-annotate", "+110+448", "[LOG-01] USER_APPROVED     -> reviewer@cliniq.trial",
    "-annotate", "+110+486", "[LOG-02] ANALYSIS_RUN      -> 12 flags (4 High)",
    "-annotate", "+110+524", "[LOG-03] FINDING_REVIEWED  -> PT-1048 Confirmed",
    "-annotate", "+110+562", "[LOG-04] REPORT_PULLED     -> cliniq_review_report.csv",
    "-fill", "#F1F5F9", "-draw", "roundrectangle 110,615 890,745 10,10",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "20", "-fill", "#0F172A",
    "-annotate", "+138+658", "One-Click Pullable Governance Reports",
    "-font", "DejaVu-Sans", "-pointsize", "19", "-fill", "#475569",
    "-annotate", "+138+698", "Export Access Roster, Audit Trail, & Run History (CSV/JSON)",
    "-font", "DejaVu-Sans-Mono", "-pointsize", "18", "-fill", "#0D9488",
    "-annotate", "+110+812", "Firestore Rule: allow update, delete: if false;",
] + card(970, 290, 1848, 940, fill="#0F172A", stroke="#1E293B") + [
    "-font", "DejaVu-Sans-Mono-Bold", "-pointsize", "20", "-fill", "#5EEAD4",
    "-annotate", "+1010+346", "STAKEHOLDER DOCS & TURNKEY DESKTOP .ZIP",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "32", "-fill", "#FFFFFF",
    "-annotate", "+1010+402", "Download & Run Locally in 4 Steps",
    "-font", "DejaVu-Sans", "-pointsize", "20", "-fill", "#CBD5E1",
    "-annotate", "+1010+450", "Includes BRD, TRD, End User Manual, README, Firebase rules,",
    "-annotate", "+1010+482", "and full React + Express source (secrets excluded).",
    "-fill", "#1E293B", "-draw", "roundrectangle 1010,528 1808,750 10,10",
    "-font", "DejaVu-Sans-Mono", "-pointsize", "20", "-fill", "#5EEAD4",
    "-annotate", "+1040+574", "$ unzip cliniq-ai-desktop-package.zip",
    "-annotate", "+1040+614", "$ cd cliniq-ai-desktop && cp .env.example .env",
    "-annotate", "+1040+654", "$ npm install",
    "-annotate", "+1040+694", "$ npm run dev   # http://localhost:3000",
    "-fill", "#0D9488", "-draw", "roundrectangle 1010,795 1808,885 10,10",
    "-font", "DejaVu-Sans-Bold", "-pointsize", "24", "-fill", "#FFFFFF",
    "-annotate", "+1060+849", "ClinIQ AI  ·  Ready for Gemini 4 Sprints Judging",
]
run_convert(s6, os.path.join(SLIDES_DIR, "slide-6.png"))


# Compile 6 slides into a smooth 54-second 1080p MP4 with 0.8s xfade transitions
out_mp4 = os.path.join(DEMO_DIR, "cliniq-ai-demo.mp4")
durations = [9, 9, 10, 8, 10, 10]
inputs = []
for idx, d in enumerate(durations, start=1):
    inputs.extend(["-loop", "1", "-t", str(d), "-i", os.path.join(SLIDES_DIR, f"slide-{idx}.png")])

# Build chained xfade filtergraph
fade = 0.8
filter_parts = []
cur_label = "[0:v]"
offset = durations[0] - fade
for idx in range(1, len(durations)):
    next_label = f"[{idx}:v]"
    out_label = f"[v{idx}]" if idx < len(durations) - 1 else "[vout]"
    filter_parts.append(
        f"{cur_label}{next_label}xfade=transition=fade:duration={fade}:offset={offset:.2f}{out_label}"
    )
    cur_label = out_label
    if idx < len(durations) - 1:
        offset += durations[idx] - fade

ffmpeg_cmd = [
    "ffmpeg", "-y",
    *inputs,
    "-filter_complex", ";".join(filter_parts) + ";[vout]format=yuv420p[final]",
    "-map", "[final]",
    "-c:v", "libx264",
    "-r", "30",
    "-pix_fmt", "yuv420p",
    "-movflags", "+faststart",
    out_mp4,
]
subprocess.run(ffmpeg_cmd, check=True)
print("GENERATED_BASE_DEMO_VIDEO:", out_mp4, os.path.getsize(out_mp4), "bytes")

/**
 * Governance & Documentation Content Registry (BRD, TRD, End User Manual).
 *
 * Feature Overview:
 * Imports the authoritative root `/docs/BRD.md`, `/docs/TRD.md`, and
 * `/docs/END_USER_MANUAL.md` files via Vite `?raw` imports so the interactive
 * Governance Docs Hub always renders, copies, prints, and downloads the exact
 * markdown stored in the repository without drift or duplication.
 *
 * Use Cases:
 * 1. In-App Document Reader: Rendering structured BRD, TRD, and End User Manual tabs.
 * 2. One-Click Sharing: Downloading individual `.md` files or copying full markdown
 *    for stakeholder distribution.
 */

import brdMarkdown from '../../docs/BRD.md?raw';
import endUserManualMarkdown from '../../docs/END_USER_MANUAL.md?raw';
import trdMarkdown from '../../docs/TRD.md?raw';
import desktopReadmeMarkdown from '../../README.md?raw';

export type GovernanceDocId = 'desktop_readme' | 'brd' | 'trd' | 'manual';

export interface GovernanceDocumentSpec {
  id: GovernanceDocId;
  shortLabel: string;
  title: string;
  subtitle: string;
  filename: string;
  version: string;
  audience: string;
  content: string;
}

export const GOVERNANCE_DOCUMENTS: GovernanceDocumentSpec[] = [
  {
    id: 'desktop_readme',
    shortLabel: 'Local Desktop README',
    title: 'Local Desktop Setup & Run Guide',
    subtitle: 'Prerequisites, .env setup, Firebase localhost auth, npm scripts, and complete package structure.',
    filename: 'README.md',
    version: 'v2.1',
    audience: 'Engineers, Clinical QA Operators, Evaluators',
    content: desktopReadmeMarkdown,
  },
  {
    id: 'brd',
    shortLabel: 'BRD',
    title: 'Business Requirements Document',
    subtitle: 'Scope, stakeholder personas, RBAC approval matrix, FR-01..FR-15, and clinical KPIs.',
    filename: 'ClinIQ_AI_BRD.md',
    version: 'v2.0',
    audience: 'Executive Sponsors, Clinical Ops, QA Leadership',
    content: brdMarkdown,
  },
  {
    id: 'trd',
    shortLabel: 'TRD',
    title: 'Technical Requirements Document',
    subtitle: 'System architecture, Firebase RBAC & Eight Pillars rules, Express APIs, and Gemini 4 pipeline.',
    filename: 'ClinIQ_AI_TRD.md',
    version: 'v2.0',
    audience: 'Security Architects, Platform Engineers, DevOps',
    content: trdMarkdown,
  },
  {
    id: 'manual',
    shortLabel: 'End User Manual',
    title: 'End User Manual',
    subtitle: 'Step-by-step operating guide for Super Admins, Admins, Clinical Reviewers, and Auditors.',
    filename: 'ClinIQ_AI_End_User_Manual.md',
    version: 'v2.0',
    audience: 'Super Admins, Admins, Clinical Reviewers',
    content: endUserManualMarkdown,
  },
];

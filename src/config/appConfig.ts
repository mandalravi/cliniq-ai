/**
 * Centralized Configuration Registry for ClinIQ AI Project Structure Documentation.
 *
 * Feature Overview:
 * This module acts as the single source of truth for every configurable constant across
 * the documentation portal and its generated artifacts. Rather than scattering model IDs,
 * GCP resource names, forbidden PII header lists, dataset cardinalities, or UI palette
 * tokens across disparate components, every parameter is grouped here for transparent
 * governance and rapid updates.
 *
 * Use Cases:
 * 1. Model Governance: Inspecting or updating verified Gemini 4 model identifiers and
 *    API versions (`v1` vs `v1beta`) referenced in backend documentation and exports.
 * 2. Infrastructure Alignment: Referencing canonical BigQuery dataset names, GCS staging
 *    bucket naming templates, Artifact Registry repositories, and default GCP regions.
 * 3. Guardrail Consistency: Ensuring the exact clinical prototype banner notice, AI
 *    transparency label, and PII rejection column list match the implementation plan.
 * 4. Client Persistence & Export: Defining localStorage keys, source markdown file URLs,
 *    and downloadable documentation filenames.
 */

/**
 * Centralized application and ClinIQ AI specification configuration object.
 */
export const APP_CONFIG = {
  app: {
    name: 'ClinIQ AI',
    subtitle: 'Project Structure Documentation',
    sourcePlanPath: '/assets/aistudio/IMPLEMENTATION_PLAN_a8cbf8ba.md',
    sourcePlanFilename: 'IMPLEMENTATION_PLAN_a8cbf8ba.md',
    exportFilename: 'PROJECT_STRUCTURE.md',
    checklistStorageKey: 'cliniq_docs_sprint_checklist_v1',
  },
  governance: {
    bootstrapSuperAdminEmail: 'super.admin@cliniq.trial',
    roleLabels: {
      super_admin: 'Super Admin',
      admin: 'Admin',
      reviewer: 'Clinical Reviewer',
    },
  },
  guardrails: {
    conceptNotice:
      'Concept prototype - synthetic data only. Not for clinical decision-making.',
    aiTransparencyLabel: 'AI-generated - verify with a domain expert',
    fallbackExplanationMessage:
      'Explanation unavailable — automated output failed evidence grounding check.',
    forbiddenPiiColumns: [
      'name',
      'dob',
      'phone',
      'email',
      'address',
      'ssn',
      'mrn',
    ] as const,
    piiRejectionStatusCode: 422,
  },
  geminiModels: {
    triageGating: {
      modelId: 'gemini-decision-1',
      apiVersion: 'v1beta',
      latencyTargetMs: '150–250 ms',
      role: 'Fast zero-output-token severity and triage urgency gating',
    },
    primaryExplanation: {
      modelId: 'gemini-4-hydrogen',
      apiVersion: 'v1',
      allowedThinkingLevels: ['low', 'medium', 'high', 'xhigh'] as const,
      role: 'Structured JSON finding explanation and executive summary',
    },
    secondaryExplanation: {
      modelId: 'gemini-4-neon',
      apiVersion: 'v1',
      allowedThinkingLevels: ['low', 'medium', 'high', 'xhigh'] as const,
      role: 'Alternative structured JSON finding explanation and synthesis',
    },
    auxiliaryModel: {
      modelId: 'gemini-4-carbon',
      apiVersion: 'v1',
      role: 'Centralized verified Gemini 4 model option in backend/app/config.py',
    },
    disallowedParameters: [
      'temperature',
      'top_p',
      'top_k',
      'thinking_budget',
      'thinking_level="minimal" (on gemini-4-neon / gemini-4-hydrogen)',
      'manual context-caching endpoints (implicit caching runs >= 4,096 tokens)',
    ] as const,
  },
  gcp: {
    defaultRegion: 'us-central1',
    artifactRegistryRepo: 'cliniq-repo',
    gcsStagingBucketPattern: 'gs://<PROJECT_ID>-cliniq-staging',
    gcsLifecycleDays: 30,
    bigQueryDataset: 'cliniq',
    enabledApis: [
      'run.googleapis.com',
      'bigquery.googleapis.com',
      'storage.googleapis.com',
      'aiplatform.googleapis.com',
      'artifactregistry.googleapis.com',
      'firebase.googleapis.com',
      'identitytoolkit.googleapis.com',
    ] as const,
  },
  syntheticDataset: {
    subjectCount: 60,
    subjectIdRange: 'PT-1001 to PT-1060',
    labRecordCount: 1800,
    scheduledWeeks: [0, 2, 4, 8, 12] as const,
    adverseEventCount: 9,
    totalGroundTruthFlags: 12,
    severityBreakdown: {
      high: 4,
      medium: 5,
      low: 3,
      forReview: 8,
    },
  },
  palette: {
    deepNavy: '#0F172A',
    clinicalTeal: '#0D9488',
    white: '#FFFFFF',
    severityHigh: '#DC2626',
    severityMedium: '#D97706',
    severityLow: '#2563EB',
  },
} as const;

export type AppConfig = typeof APP_CONFIG;

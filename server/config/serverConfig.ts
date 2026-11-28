/**
 * Centralized Server Configuration Registry for ClinIQ AI Backend.
 *
 * Feature Overview:
 * Centralizes every server-side configurable constant: verified Gemini model IDs and
 * API versions (`v1` for `gemini-4-hydrogen`, `v1beta` for `gemini-decision-1`),
 * forbidden PII column names triggering HTTP 422 rejection, standard laboratory units
 * and physiological bounds for deterministic rules, scheduled study weeks, allow-listed
 * reviewer emails, and runtime server settings.
 *
 * Use Cases:
 * 1. Model Governance: Single location to inspect or adjust verified Gemini model IDs
 *    without touching service logic.
 * 2. Clinical Rule Parameters: Canonical lab units, biological bounds, and Modified
 *    Z-Score thresholds shared between `rulesService.ts` and `anomalyService.ts`.
 * 3. Guardrail Enforcement: Canonical PII header blocklist and fallback strings.
 */

/**
 * Centralized ClinIQ AI server configuration object.
 */
export const SERVER_CONFIG = {
  port: Number(process.env.PORT ?? 3000),
  gemini: {
    userAgent: 'aistudio-build',
    decisionModelId: 'gemini-decision-1',
    decisionApiVersion: 'v1beta' as const,
    explanationModelId: 'gemini-4-hydrogen',
    summaryModelId: 'gemini-4-hydrogen',
    ttsModelId: 'gemini-3.8-flash-lite-tts',
    ttsVoiceName: 'Kore',
    explanationConcurrency: 4,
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
    allowedClinicalColumns: [
      'test_name',
      'lab_name',
      'analyte_name',
      'study_name',
      'site_name',
      'drug_name',
      'arm_name',
      'visit_name',
      'vendor_name',
      'ae_name',
      'protocol_name',
      'file_name',
    ] as const,
    personalNameModifiers: [
      'first',
      'last',
      'full',
      'patient',
      'subject',
      'participant',
      'person',
      'middle',
      'given',
      'family',
      'legal',
      'contact',
      'maiden',
      'mother',
      'father',
      'guardian',
    ] as const,
    piiRejectionStatusCode: 422,
  },
  auth: {
    allowListedEmails: [
      'super.admin@cliniq.trial',
      'qa.lead@cliniq.trial',
      'medical.monitor@cliniq.trial',
      'data.manager@cliniq.trial',
    ] as readonly string[],
    sessionTtlMs: 12 * 60 * 60 * 1000,
  },
  clinicalProtocol: {
    scheduledWeeks: [0, 2, 4, 8, 12] as readonly number[],
    standardUnits: {
      hemoglobin: 'g/dL',
      creatinine: 'mg/dL',
      glucose: 'mg/dL',
      potassium: 'mmol/L',
      alt: 'U/L',
      ast: 'U/L',
    } as Record<string, string>,
    plausibleBounds: {
      hemoglobin: { min: 3.0, max: 25.0 },
      creatinine: { min: 0.1, max: 20.0 },
      glucose: { min: 20.0, max: 800.0 },
      potassium: { min: 1.5, max: 12.0 },
      alt: { min: 1.0, max: 2000.0 },
      ast: { min: 1.0, max: 2000.0 },
    } as Record<string, { min: number; max: number }>,
    modifiedZThreshold: 4.5,
    iqrMultiplier: 3.0,
    minConsecutiveRisingPoints: 3,
    hepaticTrendThresholdU_L: 70,
  },
} as const;

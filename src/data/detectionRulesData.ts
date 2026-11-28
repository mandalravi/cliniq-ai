/**
 * Deterministic Rules, Statistical Anomaly Detectors, and 12 Planted Ground-Truth Flags.
 *
 * Feature Overview:
 * Captures the complete Sprint 2 detection specification from `IMPLEMENTATION_PLAN_a8cbf8ba.md`:
 * all 8 deterministic rules in `backend/app/services/rules.py`, all 3 statistical and
 * cross-signal detectors in `backend/app/services/anomaly.py`, the 12 planted ground-truth
 * records in `data/sample/ground_truth.csv` (4 High, 5 Medium, 3 Low), and the structured
 * JSON contracts for `FindingRecord` and Gemini 4 `response_schema`.
 *
 * Use Cases:
 * 1. Rule Reference Matrix: Powers searchable, severity-filterable inspection of every
 *    clinical trial data quality rule in `DetectionCatalogView.tsx`.
 * 2. Ground-Truth Test Verification: Lists all 12 expected subject flags (`PT-1004` to
 *    `PT-1057`) that `backend/tests/test_detection.py` asserts against.
 * 3. Contract Documentation: Displays exact machine-readable JSON schemas for backend
 *    implementers and Markdown export.
 */

import { DetectionRuleSpec, GroundTruthFlag, SeverityLevel } from '../types/projectDocs';

/**
 * Complete catalog of the 11 detection algorithms across `rules.py` and `anomaly.py`.
 */
export const DETECTION_RULES: DetectionRuleSpec[] = [
  {
    ruleId: 'RULE_MISSING_REQUIRED',
    method: 'Deterministic Rule',
    sourceFile: 'backend/app/services/rules.py',
    category: 'Completeness',
    severity: SeverityLevel.Low,
    logic: 'Flags blank or null required laboratory measurement values on scheduled lab records.',
    plantedExamples: ['PT-1041 — Week 8 hemoglobin blank/null'],
  },
  {
    ruleId: 'RULE_DUPLICATE_RECORD',
    method: 'Deterministic Rule',
    sourceFile: 'backend/app/services/rules.py',
    category: 'Uniqueness',
    severity: SeverityLevel.Low,
    logic: 'Flags exact duplicate laboratory or adverse event entries for the same subject, visit, and test.',
    plantedExamples: ['PT-1016 — Duplicate Week 4 glucose row'],
  },
  {
    ruleId: 'RULE_IMPLAUSIBLE_VALUE',
    method: 'Deterministic Rule',
    sourceFile: 'backend/app/services/rules.py',
    category: 'Plausibility',
    severity: SeverityLevel.High,
    logic: 'Flags physiologically impossible values outside biological boundaries (e.g., negative hemoglobin).',
    plantedExamples: ['PT-1004 — Hemoglobin = -13.8 g/dL'],
  },
  {
    ruleId: 'RULE_UNIT_MISMATCH',
    method: 'Deterministic Rule',
    sourceFile: 'backend/app/services/rules.py',
    category: 'Standardization',
    severity: SeverityLevel.Medium,
    logic: 'Flags unit discrepancies against trial protocol reference units per lab analyte.',
    plantedExamples: [
      'PT-1009 — Creatinine reported in umol/L',
      'PT-1033 — Glucose reported in mmol/L',
    ],
  },
  {
    ruleId: 'RULE_MISSING_VISIT',
    method: 'Deterministic Rule',
    sourceFile: 'backend/app/services/rules.py',
    category: 'Schedule Adherence',
    severity: SeverityLevel.Low,
    logic: 'Flags missing scheduled study visit windows across Weeks 0, 2, 4, 8, and 12.',
    plantedExamples: ['PT-1057 — Missing Week 8 lab panel'],
  },
  {
    ruleId: 'RULE_AE_DATE_ORDER',
    method: 'Deterministic Rule',
    sourceFile: 'backend/app/services/rules.py',
    category: 'Temporal Consistency',
    severity: SeverityLevel.Medium,
    logic: 'Flags adverse event records where end_date precedes start_date (end_date < start_date).',
    plantedExamples: ['PT-1018 — AE end_date < start_date'],
  },
  {
    ruleId: 'RULE_PRE_ENROL_EVENT',
    method: 'Deterministic Rule',
    sourceFile: 'backend/app/services/rules.py',
    category: 'Temporal Consistency',
    severity: SeverityLevel.Medium,
    logic: 'Flags adverse events whose start_date occurs before the subject enrolment date (start_date < enrol_date).',
    plantedExamples: ['PT-1025 — AE start_date < enrol_date'],
  },
  {
    ruleId: 'RULE_AE_SERIOUS_SEVERITY',
    method: 'Deterministic Rule',
    sourceFile: 'backend/app/services/rules.py',
    category: 'Safety Reconciliation',
    severity: SeverityLevel.High,
    logic: 'Flags contradictory safety coding where serious == "Y" is paired with severity == "mild".',
    plantedExamples: ['PT-1011 — serious="Y" paired with severity="mild"'],
  },
  {
    ruleId: 'ANOM_ROBUST_OUTLIER',
    method: 'Statistical / Cross-Signal',
    sourceFile: 'backend/app/services/anomaly.py',
    category: 'Statistical Outlier',
    severity: SeverityLevel.High,
    logic: 'Applies per-test Modified Z-Score (0.6745 * (x - median) / MAD) and IQR fence checks.',
    plantedExamples: ['PT-1029 — Potassium = 8.4 mmol/L'],
  },
  {
    ruleId: 'ANOM_CONSECUTIVE_TREND',
    method: 'Statistical / Cross-Signal',
    sourceFile: 'backend/app/services/anomaly.py',
    category: 'Longitudinal Trend',
    severity: SeverityLevel.Medium,
    logic: 'Detects >= 3 consecutive strictly rising laboratory measurements for an analyte on a subject.',
    plantedExamples: ['PT-1052 — AST rising 44 -> 68 -> 96 U/L'],
  },
  {
    ruleId: 'ANOM_CROSS_SIGNAL_HEPATIC',
    method: 'Statistical / Cross-Signal',
    sourceFile: 'backend/app/services/anomaly.py',
    category: 'Cross-Signal Safety',
    severity: SeverityLevel.High,
    logic: 'Combines rising ALT/AST longitudinal trend with a drug-related hepatic adverse event on the same subject.',
    plantedExamples: ['PT-1048 — ALT/AST rising 78 -> 164 -> 295 U/L + drug-related hepatic AE'],
  },
];

/**
 * All 12 planted ground-truth flags in `data/sample/ground_truth.csv`
 * (4 High, 5 Medium, 3 Low).
 */
export const GROUND_TRUTH_FLAGS: GroundTruthFlag[] = [
  {
    flagNumber: 1,
    subjectId: 'PT-1004',
    ruleId: 'RULE_IMPLAUSIBLE_VALUE',
    severity: SeverityLevel.High,
    category: 'Plausibility',
    evidenceSummary: 'Hemoglobin = -13.8 g/dL (physiologically impossible negative value)',
    detectorFile: 'backend/app/services/rules.py',
  },
  {
    flagNumber: 2,
    subjectId: 'PT-1011',
    ruleId: 'RULE_AE_SERIOUS_SEVERITY',
    severity: SeverityLevel.High,
    category: 'Safety Reconciliation',
    evidenceSummary: 'Adverse event coded serious = "Y" paired with severity = "mild"',
    detectorFile: 'backend/app/services/rules.py',
  },
  {
    flagNumber: 3,
    subjectId: 'PT-1029',
    ruleId: 'ANOM_ROBUST_OUTLIER',
    severity: SeverityLevel.High,
    category: 'Statistical Outlier',
    evidenceSummary: 'Potassium = 8.4 mmol/L exceeding Modified Z-Score & IQR fence',
    detectorFile: 'backend/app/services/anomaly.py',
  },
  {
    flagNumber: 4,
    subjectId: 'PT-1048',
    ruleId: 'ANOM_CROSS_SIGNAL_HEPATIC',
    severity: SeverityLevel.High,
    category: 'Cross-Signal Safety',
    evidenceSummary: 'Rising ALT/AST trend (78 -> 164 -> 295 U/L) + drug-related hepatic AE',
    detectorFile: 'backend/app/services/anomaly.py',
  },
  {
    flagNumber: 5,
    subjectId: 'PT-1009',
    ruleId: 'RULE_UNIT_MISMATCH',
    severity: SeverityLevel.Medium,
    category: 'Standardization',
    evidenceSummary: 'Creatinine reported in umol/L instead of trial standard unit',
    detectorFile: 'backend/app/services/rules.py',
  },
  {
    flagNumber: 6,
    subjectId: 'PT-1033',
    ruleId: 'RULE_UNIT_MISMATCH',
    severity: SeverityLevel.Medium,
    category: 'Standardization',
    evidenceSummary: 'Glucose reported in mmol/L instead of trial standard unit',
    detectorFile: 'backend/app/services/rules.py',
  },
  {
    flagNumber: 7,
    subjectId: 'PT-1018',
    ruleId: 'RULE_AE_DATE_ORDER',
    severity: SeverityLevel.Medium,
    category: 'Temporal Consistency',
    evidenceSummary: 'Adverse event end_date < start_date',
    detectorFile: 'backend/app/services/rules.py',
  },
  {
    flagNumber: 8,
    subjectId: 'PT-1025',
    ruleId: 'RULE_PRE_ENROL_EVENT',
    severity: SeverityLevel.Medium,
    category: 'Temporal Consistency',
    evidenceSummary: 'Adverse event start_date precedes subject enrol_date',
    detectorFile: 'backend/app/services/rules.py',
  },
  {
    flagNumber: 9,
    subjectId: 'PT-1052',
    ruleId: 'ANOM_CONSECUTIVE_TREND',
    severity: SeverityLevel.Medium,
    category: 'Longitudinal Trend',
    evidenceSummary: 'AST >= 3 consecutive strictly rising readings: 44 -> 68 -> 96 U/L',
    detectorFile: 'backend/app/services/anomaly.py',
  },
  {
    flagNumber: 10,
    subjectId: 'PT-1041',
    ruleId: 'RULE_MISSING_REQUIRED',
    severity: SeverityLevel.Low,
    category: 'Completeness',
    evidenceSummary: 'Week 8 hemoglobin value is blank/null',
    detectorFile: 'backend/app/services/rules.py',
  },
  {
    flagNumber: 11,
    subjectId: 'PT-1016',
    ruleId: 'RULE_DUPLICATE_RECORD',
    severity: SeverityLevel.Low,
    category: 'Uniqueness',
    evidenceSummary: 'Exact duplicate Week 4 glucose laboratory record',
    detectorFile: 'backend/app/services/rules.py',
  },
  {
    flagNumber: 12,
    subjectId: 'PT-1057',
    ruleId: 'RULE_MISSING_VISIT',
    severity: SeverityLevel.Low,
    category: 'Schedule Adherence',
    evidenceSummary: 'Missing scheduled Week 8 laboratory visit records',
    detectorFile: 'backend/app/services/rules.py',
  },
];

/**
 * Canonical JSON contract emitted by every rule and anomaly detector.
 */
export const FINDING_RECORD_SCHEMA = `{
  "finding_id": "string (UUID)",
  "subject_id": "string (e.g. PT-1048)",
  "category": "string",
  "rule_id": "string (e.g. ANOM_CROSS_SIGNAL_HEPATIC)",
  "severity": "High | Medium | Low",
  "evidence": [
    {
      "field": "string",
      "value": "string | number | null",
      "expected": "string",
      "source_row": "integer"
    }
  ],
  "detection_method": "deterministic_rule | statistical_anomaly | cross_signal",
  "score": "number",
  "status": "open"
}`;

/**
 * Canonical Gemini 4 `response_schema` enforced by `backend/app/services/explain.py`.
 */
export const GEMINI_EXPLANATION_SCHEMA = `{
  "plain_english_summary": "string (<= 60 words)",
  "why_it_may_matter": "string",
  "confidence": "low | medium | high",
  "suggested_next_checks": ["string"],
  "assumptions_or_limits": "string",
  "evidence_cited": ["string"]
}`;

/**
 * Shared Clinical Domain Data Contracts for ClinIQ AI Backend & Frontend.
 *
 * Feature Overview:
 * Defines every canonical data structure exchanged between the Express API server,
 * deterministic/statistical detection engines, Gemini 4 explanation pipeline, human
 * review audit store, and the React dashboard. Ensures strict type safety across
 * CSV records, machine-readable `FindingRecord` evidence arrays, `gemini-decision-1`
 * gating scores, grounded JSON explanations, and append-only review records.
 *
 * Use Cases:
 * 1. Backend Service Contracts: Typing inputs and outputs across `ingestService`,
 *    `rulesService`, `anomalyService`, `explainService`, and `reportService`.
 * 2. Frontend API Typing: Consumed by React pages and components via clean TypeScript
 *    imports without bundling server runtime code.
 */

export enum ClinicalSeverity {
  High = 'High',
  Medium = 'Medium',
  Low = 'Low',
}

export enum ReviewDecision {
  Confirm = 'Confirm',
  Dismiss = 'Dismiss',
  NeedsFollowUp = 'Needs follow-up',
}

export interface SubjectRecord {
  subject_id: string;
  site_id: string;
  arm: string;
  enrol_date: string;
  age_group: string;
  sex: string;
  source_row: number;
}

export interface LabRecord {
  subject_id: string;
  visit_week: number;
  visit_date: string;
  test_name: string;
  value: number | null;
  unit: string;
  source_row: number;
}

export interface AdverseEventRecord {
  ae_id: string;
  subject_id: string;
  ae_term: string;
  start_date: string;
  end_date: string;
  serious: 'Y' | 'N';
  severity: 'mild' | 'moderate' | 'severe';
  related: 'Y' | 'N';
  source_row: number;
}

export interface EvidenceItem {
  field: string;
  value: string | number | null;
  expected: string;
  source_row: number;
}

export interface FindingRecord {
  finding_id: string;
  run_id: string;
  subject_id: string;
  category: string;
  rule_id: string;
  severity: ClinicalSeverity;
  evidence: EvidenceItem[];
  detection_method: 'deterministic_rule' | 'statistical_anomaly' | 'cross_signal';
  score: number;
  status: 'open' | 'confirmed' | 'dismissed' | 'needs_follow_up';
  evidence_summary: string;
}

export interface DecisionGatingResult {
  model: string;
  urgency_score: number;
  normalized_urgency: number;
  immediate_review_probability: number;
  confidence: number;
  top_urgency_label: string;
  latency_ms: number;
  total_output_tokens: number;
}

export interface GeminiExplanationPayload {
  plain_english_summary: string;
  why_it_may_matter: string;
  confidence: 'low' | 'medium' | 'high';
  suggested_next_checks: string[];
  assumptions_or_limits: string;
  evidence_cited: string[];
}

export interface ExplanationRecord {
  cache_key: string;
  finding_id: string;
  model_id: string;
  cache_hit: boolean;
  is_valid: boolean;
  grounding_notes: string[];
  gating: DecisionGatingResult | null;
  explanation: GeminiExplanationPayload;
  created_at: string;
}

export interface ReviewRecord {
  review_id: string;
  finding_id: string;
  decision: ReviewDecision;
  note: string;
  reviewed_by: string;
  reviewed_at: string;
}

export interface EnrichedFinding extends FindingRecord {
  explanation: ExplanationRecord | null;
  reviews: ReviewRecord[];
  latest_review: ReviewRecord | null;
}

export interface ExecutiveSummaryPayload {
  overview: string;
  key_themes: string[];
  top_review_priorities: string[];
  limitations_note: string;
  model_id: string;
  generated_at: string;
}

export interface BatchDataset {
  batch_id: string;
  source_label: string;
  uploaded_at: string;
  uploaded_by: string;
  subjects: SubjectRecord[];
  labs: LabRecord[];
  adverse_events: AdverseEventRecord[];
  counts: {
    subjects: number;
    labs: number;
    adverse_events: number;
  };
}

export interface RunKpis {
  potential_flags: number;
  high_priority: number;
  medium_priority: number;
  low_priority: number;
  for_review: number;
  reviewed_count: number;
  confirmed_count: number;
  dismissed_count: number;
  needs_follow_up_count: number;
  cache_hits: number;
}

export interface AnalysisRun {
  run_id: string;
  batch_id: string;
  source_label: string;
  status: 'completed' | 'failed';
  created_at: string;
  created_by: string;
  dataset_counts: {
    subjects: number;
    labs: number;
    adverse_events: number;
  };
  kpis: RunKpis;
  category_breakdown: Array<{ category: string; count: number }>;
  executive_summary: ExecutiveSummaryPayload | null;
  findings: EnrichedFinding[];
}

export interface AuthenticatedReviewer {
  email: string;
  display_name: string;
  role: string;
}

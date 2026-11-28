/**
 * TypeScript Contracts for the Clinical Trial Dummy Data Generator & Workbench.
 *
 * Feature Overview:
 * Defines all strongly typed models powering the four clinical trial workbench artifacts:
 *   1. Full Clinical Trial Protocol (synopsis, eligibility criteria, Schedule of
 *      Assessments matrix, and safety stopping rules).
 *   2. CDASH-aligned eCRF Specification (forms, variables, codelists, and live edit checks).
 *   3. EDC Subject & Clinical Domain Records (`DM`, `VS`, `AE`, `EX`, `LB`) plus
 *      interactive Data Queries and consolidated Subject Casebooks.
 *   4. External Central Lab Vendor Transfers and side-by-side EDC Reconciliation diffs.
 *
 * Use Cases:
 * 1. Deterministic Synthetic Study Generation: Driving reproducible PRNG cohorts across
 *    three therapeutic study templates with configurable subject counts & discrepancy rates.
 * 2. Multi-Format Export & Analyzer Bridging: Typing CSV, Markdown, and JSON bundle files
 *    and mapping generated domains into ClinIQ AI's ingestion API.
 */

export type TherapeuticTemplateId = 'hepatology' | 'oncology' | 'cardiology';

export type EdcDomainCode = 'DM' | 'VS' | 'AE' | 'EX' | 'LB';

export interface ProtocolScheduleRow {
  assessment: string;
  category: 'Eligibility' | 'Safety' | 'Efficacy' | 'Treatment';
  cdashDomain: string;
  screening: string;
  day1: string;
  week2: string;
  week4: string;
  week8: string;
  week12: string;
  followUp: string;
}

export interface SafetyStoppingRule {
  ruleId: string;
  title: string;
  triggerCondition: string;
  requiredAction: string;
  escalationWindow: string;
}

export interface StudyLabSpec {
  testCode: string;
  testName: string;
  loincCode: string;
  unit: string;
  altWrongUnit: string;
  normalLow: number;
  normalHigh: number;
  mean: number;
  sd: number;
  criticalHigh: number;
}

export interface StudyTemplateSpec {
  id: TherapeuticTemplateId;
  protocolId: string;
  shortTitle: string;
  fullTitle: string;
  therapeuticArea: string;
  phase: string;
  sponsor: string;
  investigationalProduct: string;
  comparator: string;
  routeAndDose: string;
  primaryEndpoint: string;
  secondaryEndpoints: string[];
  studyDesignSummary: string;
  arms: Array<{ code: string; label: string; allocationRatio: string }>;
  sites: string[];
  inclusionCriteria: string[];
  exclusionCriteria: string[];
  scheduleOfAssessments: ProtocolScheduleRow[];
  stoppingRules: SafetyStoppingRule[];
  labPanel: StudyLabSpec[];
  aeTerms: Array<{ term: string; soc: string; typicalRelated: boolean }>;
}

export interface EcrfFieldSpec {
  fieldId: string;
  domain: EdcDomainCode;
  cdashVariable: string;
  label: string;
  dataType: 'text' | 'number' | 'date' | 'select' | 'boolean';
  required: boolean;
  unit?: string;
  codelist?: string[];
  min?: number;
  max?: number;
  helpText: string;
}

export interface EcrfEditCheckSpec {
  checkId: string;
  domain: EdcDomainCode;
  severity: 'Hard Stop' | 'Soft Query';
  targetField: string;
  description: string;
  expressionSummary: string;
}

export interface EdcDmRecord {
  STUDYID: string;
  SITEID: string;
  SUBJID: string;
  USUBJID: string;
  ARMCD: string;
  ARM: string;
  RFICDTC: string;
  AGE: number;
  AGEU: 'YEARS';
  SEX: 'F' | 'M';
  RACE: string;
  COUNTRY: string;
  STATUS: 'Enrolled' | 'Active' | 'Completed' | 'Discontinued';
}

export interface EdcVsRecord {
  STUDYID: string;
  SITEID: string;
  SUBJID: string;
  VISITNUM: number;
  VISIT: string;
  VSDTC: string;
  SYSBP: number;
  DIABP: number;
  PULSE: number;
  TEMP_C: number;
  WEIGHT_KG: number;
}

export interface EdcAeRecord {
  STUDYID: string;
  SITEID: string;
  SUBJID: string;
  AEID: string;
  AETERM: string;
  AEBODSYS: string;
  AESTDTC: string;
  AEENDTC: string;
  AESEV: 'Mild' | 'Moderate' | 'Severe';
  AESER: 'Y' | 'N';
  AEREL: 'Related' | 'Possibly Related' | 'Not Related';
  AEOUT: 'Recovered' | 'Recovering' | 'Not Recovered';
}

export interface EdcExRecord {
  STUDYID: string;
  SITEID: string;
  SUBJID: string;
  EXID: string;
  EXTRT: string;
  EXDOSE: number;
  EXDOSU: string;
  EXROUTE: string;
  EXSTDTC: string;
  EXENDTC: string;
  ADHERENCE_PCT: number;
}

export interface EdcLbRecord {
  STUDYID: string;
  SITEID: string;
  SUBJID: string;
  VISITNUM: number;
  VISIT: string;
  LBDTC: string;
  SPECIMEN_ID: string;
  LBTESTCD: string;
  LBTEST: string;
  LBORRES: number;
  LBORRESU: string;
  LBNRLO: number;
  LBNRHI: number;
  LBNRIND: 'LOW' | 'NORMAL' | 'HIGH' | 'CRITICAL';
}

export type QueryStatus = 'Open' | 'Answered' | 'Closed';

export interface EdcDataQuery {
  queryId: string;
  domain: EdcDomainCode;
  subjectId: string;
  siteId: string;
  visit: string;
  field: string;
  severity: 'High' | 'Medium' | 'Low';
  status: QueryStatus;
  openedAt: string;
  ruleRef: string;
  message: string;
  siteResponse: string;
  resolvedBy: string;
}

export interface VendorLabTransferRecord {
  TRANSFER_BATCH_ID: string;
  VENDOR_NAME: string;
  ACCESSION_ID: string;
  SPECIMEN_ID: string;
  SUBJID: string;
  SITEID: string;
  VISIT: string;
  COLLECTION_DATE: string;
  LOINC: string;
  TESTCD: string;
  TEST_NAME: string;
  RESULT_VALUE: number;
  RESULT_UNIT: string;
  REF_LOW: number;
  REF_HIGH: number;
  REPORTED_AT: string;
}

export type ReconciliationStatus =
  | 'Matched'
  | 'Value Mismatch'
  | 'Unit Mismatch'
  | 'Date Mismatch'
  | 'Missing in EDC'
  | 'Missing in Vendor';

export interface LabReconciliationRow {
  reconId: string;
  subjectId: string;
  siteId: string;
  visit: string;
  testCode: string;
  testName: string;
  specimenId: string;
  edcValue: number | null;
  edcUnit: string | null;
  edcDate: string | null;
  vendorValue: number | null;
  vendorUnit: string | null;
  vendorDate: string | null;
  status: ReconciliationStatus;
  deltaDescription: string;
  reconciled: boolean;
  linkedQueryId: string | null;
}

export interface WorkbenchConfig {
  templateId: TherapeuticTemplateId;
  subjectCount: number;
  discrepancyRatePct: number;
  seed: number;
}

export interface WorkbenchDatasetBundle {
  config: WorkbenchConfig;
  template: StudyTemplateSpec;
  generatedAtIso: string;
  transferBatchId: string;
  dm: EdcDmRecord[];
  vs: EdcVsRecord[];
  ae: EdcAeRecord[];
  ex: EdcExRecord[];
  lb: EdcLbRecord[];
  queries: EdcDataQuery[];
  vendorLabs: VendorLabTransferRecord[];
  reconciliation: LabReconciliationRow[];
}

export interface ExportBundleFile {
  id: string;
  filename: string;
  artifactGroup: 'Protocol' | 'eCRF' | 'EDC Domains' | 'Central Lab' | 'Full Bundle';
  format: 'md' | 'csv' | 'json';
  description: string;
  recordCountLabel: string;
  content: string;
}

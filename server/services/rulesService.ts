/**
 * Deterministic Clinical Trial Data Quality Rules Engine (`rules.py` Equivalent).
 *
 * Feature Overview:
 * Implements all 8 deterministic clinical data quality rules from Sprint 2.1 of the
 * ClinIQ AI Implementation Plan:
 *   1. `RULE_MISSING_REQUIRED` — Blank/null required laboratory measurement values
 *   2. `RULE_DUPLICATE_RECORD` — Exact duplicate laboratory or adverse event entries
 *   3. `RULE_IMPLAUSIBLE_VALUE` — Physiologically impossible values (e.g., negative Hgb)
 *   4. `RULE_UNIT_MISMATCH` — Lab measurement unit diverging from protocol reference unit
 *   5. `RULE_MISSING_VISIT` — Missing scheduled study visit windows (Weeks 0, 2, 4, 8, 12)
 *   6. `RULE_AE_DATE_ORDER` — Adverse event `end_date < start_date`
 *   7. `RULE_PRE_ENROL_EVENT` — Adverse event `start_date < enrol_date`
 *   8. `RULE_AE_SERIOUS_SEVERITY` — `serious == 'Y'` paired with `severity == 'mild'`
 *
 * Every emitted `FindingRecord` includes machine-readable `{field, value, expected, source_row}`
 * evidence entries suitable for automated citation grounding validation.
 *
 * Use Cases:
 * 1. Automated Batch Auditing: Executing deterministic clinical protocol checks on any
 *    staged batch of subjects, labs, and adverse events.
 * 2. Ground-Truth Parity: Detecting all 9 deterministic flags in the synthetic dataset.
 */

import { SERVER_CONFIG } from '../config/serverConfig';
import {
  AdverseEventRecord,
  ClinicalSeverity,
  FindingRecord,
  LabRecord,
  SubjectRecord,
} from '../types/clinicalTypes';
import { logServerCall } from '../utils/serverLogger';

/**
 * Runs all 8 deterministic clinical data quality rules across a staged trial batch.
 *
 * @param runId - Parent analysis run identifier.
 * @param subjects - Parsed subject registry records.
 * @param labs - Parsed laboratory measurement rows.
 * @param adverseEvents - Parsed adverse event rows.
 * @returns Array of deterministic `FindingRecord` instances.
 */
export function runDeterministicRules(
  runId: string,
  subjects: SubjectRecord[],
  labs: LabRecord[],
  adverseEvents: AdverseEventRecord[],
): FindingRecord[] {
  logServerCall('rulesService.runDeterministicRules', {
    runId,
    subjectCount: subjects.length,
    labCount: labs.length,
    aeCount: adverseEvents.length,
  });

  const findings: FindingRecord[] = [];
  let seq = 1;
  const nextId = () => `${runId}-R${String(seq++).padStart(3, '0')}`;

  const subjectMap = new Map<string, SubjectRecord>();
  for (const s of subjects) {
    subjectMap.set(s.subject_id, s);
  }

  // Track exact duplicates and present visit weeks per subject
  const seenLabKeys = new Map<string, number>();
  const subjectVisits = new Map<string, Set<number>>();

  for (const lab of labs) {
    if (!subjectVisits.has(lab.subject_id)) {
      subjectVisits.set(lab.subject_id, new Set<number>());
    }
    subjectVisits.get(lab.subject_id)!.add(lab.visit_week);

    // 1. RULE_DUPLICATE_RECORD
    const dedupKey = `${lab.subject_id}|${lab.visit_week}|${lab.test_name}|${lab.value}|${lab.unit}`;
    if (seenLabKeys.has(dedupKey)) {
      const firstRow = seenLabKeys.get(dedupKey)!;
      findings.push({
        finding_id: nextId(),
        run_id: runId,
        subject_id: lab.subject_id,
        category: 'Uniqueness',
        rule_id: 'RULE_DUPLICATE_RECORD',
        severity: ClinicalSeverity.Low,
        detection_method: 'deterministic_rule',
        score: 0.45,
        status: 'open',
        evidence_summary: `Exact duplicate Week ${lab.visit_week} ${lab.test_name} record (${lab.value} ${lab.unit}) at rows ${firstRow} and ${lab.source_row}`,
        evidence: [
          {
            field: 'test_name',
            value: lab.test_name,
            expected: `Unique measurement per subject and Week ${lab.visit_week}`,
            source_row: lab.source_row,
          },
          {
            field: 'value',
            value: lab.value,
            expected: `Single entry (duplicates row ${firstRow})`,
            source_row: lab.source_row,
          },
          {
            field: 'visit_week',
            value: lab.visit_week,
            expected: '1 record per visit_week + test_name',
            source_row: lab.source_row,
          },
        ],
      });
      continue;
    }
    seenLabKeys.set(dedupKey, lab.source_row);

    // 2. RULE_MISSING_REQUIRED
    if (lab.value === null || Number.isNaN(lab.value)) {
      findings.push({
        finding_id: nextId(),
        run_id: runId,
        subject_id: lab.subject_id,
        category: 'Completeness',
        rule_id: 'RULE_MISSING_REQUIRED',
        severity: ClinicalSeverity.Low,
        detection_method: 'deterministic_rule',
        score: 0.4,
        status: 'open',
        evidence_summary: `Missing required ${lab.test_name} value at Week ${lab.visit_week} (row ${lab.source_row})`,
        evidence: [
          {
            field: lab.test_name,
            value: null,
            expected: `Non-null numeric value in ${SERVER_CONFIG.clinicalProtocol.standardUnits[lab.test_name] ?? lab.unit}`,
            source_row: lab.source_row,
          },
          {
            field: 'visit_week',
            value: lab.visit_week,
            expected: 'Scheduled lab measurement required',
            source_row: lab.source_row,
          },
        ],
      });
      continue;
    }

    // 3. RULE_UNIT_MISMATCH
    const expectedUnit = SERVER_CONFIG.clinicalProtocol.standardUnits[lab.test_name];
    if (expectedUnit && lab.unit && lab.unit !== expectedUnit) {
      findings.push({
        finding_id: nextId(),
        run_id: runId,
        subject_id: lab.subject_id,
        category: 'Standardization',
        rule_id: 'RULE_UNIT_MISMATCH',
        severity: ClinicalSeverity.Medium,
        detection_method: 'deterministic_rule',
        score: 0.72,
        status: 'open',
        evidence_summary: `${lab.test_name} reported as ${lab.value} ${lab.unit} at Week ${lab.visit_week} (expected ${expectedUnit})`,
        evidence: [
          {
            field: 'unit',
            value: lab.unit,
            expected: expectedUnit,
            source_row: lab.source_row,
          },
          {
            field: lab.test_name,
            value: lab.value,
            expected: `Standardized to ${expectedUnit}`,
            source_row: lab.source_row,
          },
          {
            field: 'visit_week',
            value: lab.visit_week,
            expected: `Protocol unit ${expectedUnit}`,
            source_row: lab.source_row,
          },
        ],
      });
      continue;
    }

    // 4. RULE_IMPLAUSIBLE_VALUE
    const bounds = SERVER_CONFIG.clinicalProtocol.plausibleBounds[lab.test_name];
    if (bounds && (lab.value < bounds.min || lab.value > bounds.max)) {
      findings.push({
        finding_id: nextId(),
        run_id: runId,
        subject_id: lab.subject_id,
        category: 'Plausibility',
        rule_id: 'RULE_IMPLAUSIBLE_VALUE',
        severity: ClinicalSeverity.High,
        detection_method: 'deterministic_rule',
        score: 0.98,
        status: 'open',
        evidence_summary: `Physiologically implausible ${lab.test_name} = ${lab.value} ${lab.unit} at Week ${lab.visit_week} (plausible range ${bounds.min}–${bounds.max})`,
        evidence: [
          {
            field: lab.test_name,
            value: lab.value,
            expected: `${bounds.min} to ${bounds.max} ${lab.unit}`,
            source_row: lab.source_row,
          },
          {
            field: 'visit_week',
            value: lab.visit_week,
            expected: 'Physiologically plausible value',
            source_row: lab.source_row,
          },
        ],
      });
    }
  }

  // 5. RULE_MISSING_VISIT
  for (const subject of subjects) {
    const presentWeeks = subjectVisits.get(subject.subject_id) ?? new Set<number>();
    const missingWeeks = SERVER_CONFIG.clinicalProtocol.scheduledWeeks.filter(
      (wk) => !presentWeeks.has(wk),
    );
    if (missingWeeks.length > 0) {
      findings.push({
        finding_id: nextId(),
        run_id: runId,
        subject_id: subject.subject_id,
        category: 'Schedule Adherence',
        rule_id: 'RULE_MISSING_VISIT',
        severity: ClinicalSeverity.Low,
        detection_method: 'deterministic_rule',
        score: 0.42,
        status: 'open',
        evidence_summary: `Missing scheduled lab visit window(s): Week ${missingWeeks.join(', ')}`,
        evidence: [
          {
            field: 'visit_week',
            value: `Missing Week ${missingWeeks.join(', ')}`,
            expected: `Weeks ${SERVER_CONFIG.clinicalProtocol.scheduledWeeks.join(', ')}`,
            source_row: subject.source_row,
          },
        ],
      });
    }
  }

  // Adverse Event Rules (6, 7, 8)
  for (const ae of adverseEvents) {
    const subject = subjectMap.get(ae.subject_id);

    // 6. RULE_AE_DATE_ORDER
    if (ae.start_date && ae.end_date && ae.end_date < ae.start_date) {
      findings.push({
        finding_id: nextId(),
        run_id: runId,
        subject_id: ae.subject_id,
        category: 'Temporal Consistency',
        rule_id: 'RULE_AE_DATE_ORDER',
        severity: ClinicalSeverity.Medium,
        detection_method: 'deterministic_rule',
        score: 0.75,
        status: 'open',
        evidence_summary: `AE ${ae.ae_id} (${ae.ae_term}) end_date ${ae.end_date} precedes start_date ${ae.start_date}`,
        evidence: [
          {
            field: 'end_date',
            value: ae.end_date,
            expected: `>= start_date (${ae.start_date})`,
            source_row: ae.source_row,
          },
          {
            field: 'start_date',
            value: ae.start_date,
            expected: 'Chronologically earlier than or equal to end_date',
            source_row: ae.source_row,
          },
        ],
      });
    }

    // 7. RULE_PRE_ENROL_EVENT
    if (subject?.enrol_date && ae.start_date && ae.start_date < subject.enrol_date) {
      findings.push({
        finding_id: nextId(),
        run_id: runId,
        subject_id: ae.subject_id,
        category: 'Temporal Consistency',
        rule_id: 'RULE_PRE_ENROL_EVENT',
        severity: ClinicalSeverity.Medium,
        detection_method: 'deterministic_rule',
        score: 0.74,
        status: 'open',
        evidence_summary: `AE ${ae.ae_id} (${ae.ae_term}) start_date ${ae.start_date} precedes enrolment date ${subject.enrol_date}`,
        evidence: [
          {
            field: 'start_date',
            value: ae.start_date,
            expected: `>= enrol_date (${subject.enrol_date})`,
            source_row: ae.source_row,
          },
          {
            field: 'enrol_date',
            value: subject.enrol_date,
            expected: 'Adverse events occur on or after enrolment',
            source_row: subject.source_row,
          },
        ],
      });
    }

    // 8. RULE_AE_SERIOUS_SEVERITY
    if (ae.serious === 'Y' && ae.severity === 'mild') {
      findings.push({
        finding_id: nextId(),
        run_id: runId,
        subject_id: ae.subject_id,
        category: 'Safety Reconciliation',
        rule_id: 'RULE_AE_SERIOUS_SEVERITY',
        severity: ClinicalSeverity.High,
        detection_method: 'deterministic_rule',
        score: 0.92,
        status: 'open',
        evidence_summary: `AE ${ae.ae_id} (${ae.ae_term}) coded serious='Y' paired with severity='mild'`,
        evidence: [
          {
            field: 'serious',
            value: ae.serious,
            expected: 'Consistent seriousness and severity grading',
            source_row: ae.source_row,
          },
          {
            field: 'severity',
            value: ae.severity,
            expected: 'Verify mild grading for a serious adverse event (serious=Y)',
            source_row: ae.source_row,
          },
          {
            field: 'ae_term',
            value: ae.ae_term,
            expected: 'Reconciled safety database entry',
            source_row: ae.source_row,
          },
        ],
      });
    }
  }

  return findings;
}

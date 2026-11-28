/**
 * Seeded Synthetic Clinical Trial Dataset Generator (60 Subjects, 1,800 Labs, 9 AEs).
 *
 * Feature Overview:
 * Deterministically builds the exact synthetic clinical trial dataset specified in
 * Sprint 1.2 and Sprint 2 of `IMPLEMENTATION_PLAN_a8cbf8ba.md`:
 * - 60 de-identified subjects (`PT-1001` to `PT-1060`)
 * - Longitudinal laboratory measurements across Weeks 0, 2, 4, 8, and 12
 * - 9 adverse event records
 * - 12 planted ground-truth anomalies (4 High, 5 Medium, 3 Low)
 *
 * Also builds an intentional PII-violating sample CSV (`name`, `dob` columns) so
 * reviewers can test the HTTP 422 PII ingestion guardrail interactively from the UI.
 *
 * Use Cases:
 * 1. One-Click Sample Run: Powers "Use sample dataset" on the Upload screen.
 * 2. Sample CSV Downloads: Exports `subjects.csv`, `labs.csv`, and `adverse_events.csv`
 *    so users can test real drag-and-drop CSV uploads.
 * 3. PII Guardrail Demo: Supplies a test file containing forbidden `name` / `dob`
 *    headers to verify HTTP 422 rejection.
 */

import { SERVER_CONFIG } from '../config/serverConfig';
import {
  AdverseEventRecord,
  LabRecord,
  SubjectRecord,
} from '../types/clinicalTypes';
import { logServerCall } from '../utils/serverLogger';
import { serializeCsv } from './csvParser';

const SITES = ['SITE-01', 'SITE-02', 'SITE-03', 'SITE-04'] as const;
const ARMS = ['Placebo', 'ClinIQ-100mg', 'ClinIQ-250mg'] as const;
const AGE_GROUPS = ['30-39', '40-49', '50-59', '60-69'] as const;
const SEXES = ['F', 'M'] as const;

const ANALYTES: Array<{
  test_name: string;
  unit: string;
  baseline: number;
  spread: number;
  decimals: number;
}> = [
  { test_name: 'hemoglobin', unit: 'g/dL', baseline: 13.8, spread: 0.7, decimals: 1 },
  { test_name: 'creatinine', unit: 'mg/dL', baseline: 0.92, spread: 0.11, decimals: 2 },
  { test_name: 'glucose', unit: 'mg/dL', baseline: 94.0, spread: 6.5, decimals: 1 },
  { test_name: 'potassium', unit: 'mmol/L', baseline: 4.2, spread: 0.25, decimals: 2 },
  { test_name: 'alt', unit: 'U/L', baseline: 24.0, spread: 4.0, decimals: 1 },
  { test_name: 'ast', unit: 'U/L', baseline: 23.0, spread: 3.5, decimals: 1 },
];

/**
 * Adds a specified number of days to an ISO `YYYY-MM-DD` date string.
 *
 * @param isoDate - Base date string in `YYYY-MM-DD` format.
 * @param days - Number of calendar days to offset.
 * @returns Resulting `YYYY-MM-DD` string.
 */
function addDays(isoDate: string, days: number): string {
  const date = new Date(`${isoDate}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * Computes a deterministic, non-monotonic visit offset so healthy synthetic subjects
 * remain physiologically stable and never spuriously trigger 3-point rising trends.
 *
 * @param subjectIndex - 1-based subject ordinal (1–60).
 * @param analyteIndex - Analyte ordinal (0–5).
 * @param weekIndex - Visit index (0–4).
 * @returns Small oscillating offset in `[-1, 1]`.
 */
function deterministicOscillation(
  subjectIndex: number,
  analyteIndex: number,
  weekIndex: number,
): number {
  const subjectBias = (((subjectIndex * 17 + analyteIndex * 31) % 11) - 5) / 10;
  const visitWave = [0.0, 0.22, -0.18, 0.2, -0.15][weekIndex] ?? 0;
  return subjectBias * 0.55 + visitWave * 0.45;
}

/**
 * Generates the seeded synthetic clinical trial dataset (60 subjects, ~1,800 labs, 9 AEs)
 * containing all 12 planted ground-truth flags from the ClinIQ AI implementation plan.
 *
 * @returns Structured subjects, labs, and adverse event records with exact `source_row` indices.
 */
export function generateSyntheticDataset(): {
  subjects: SubjectRecord[];
  labs: LabRecord[];
  adverse_events: AdverseEventRecord[];
} {
  logServerCall('syntheticDataService.generateSyntheticDataset', {
    subjectCount: 60,
    scheduledWeeks: SERVER_CONFIG.clinicalProtocol.scheduledWeeks,
  });

  const subjects: SubjectRecord[] = [];
  for (let i = 1; i <= 60; i += 1) {
    const subjectId = `PT-${1000 + i}`;
    const enrolDate = addDays('2026-01-12', (i % 28));
    subjects.push({
      subject_id: subjectId,
      site_id: SITES[(i - 1) % SITES.length],
      arm: ARMS[(i - 1) % ARMS.length],
      enrol_date: subjectId === 'PT-1025' ? '2026-02-10' : enrolDate,
      age_group: AGE_GROUPS[(i - 1) % AGE_GROUPS.length],
      sex: SEXES[i % 2],
      source_row: i + 1,
    });
  }

  const labs: LabRecord[] = [];
  let labSourceRow = 2;

  for (let sIdx = 0; sIdx < subjects.length; sIdx += 1) {
    const subject = subjects[sIdx];
    const subjectOrdinal = sIdx + 1;

    for (let wIdx = 0; wIdx < SERVER_CONFIG.clinicalProtocol.scheduledWeeks.length; wIdx += 1) {
      const week = SERVER_CONFIG.clinicalProtocol.scheduledWeeks[wIdx];

      // Planted Anomaly #12 (Low): PT-1057 missing scheduled Week 8 labs
      if (subject.subject_id === 'PT-1057' && week === 8) {
        continue;
      }

      const visitDate = addDays(subject.enrol_date, week * 7);

      for (let aIdx = 0; aIdx < ANALYTES.length; aIdx += 1) {
        const analyte = ANALYTES[aIdx];
        const osc = deterministicOscillation(subjectOrdinal, aIdx, wIdx);
        let value: number | null = Number(
          (analyte.baseline + osc * analyte.spread).toFixed(analyte.decimals),
        );
        let unit = analyte.unit;

        // Planted Anomaly #1 (High): PT-1004 negative hemoglobin (-13.8 g/dL)
        if (subject.subject_id === 'PT-1004' && week === 4 && analyte.test_name === 'hemoglobin') {
          value = -13.8;
        }

        // Planted Anomaly #3 (High): PT-1029 potassium outlier (8.4 mmol/L)
        if (subject.subject_id === 'PT-1029' && week === 8 && analyte.test_name === 'potassium') {
          value = 8.4;
        }

        // Planted Anomaly #4 (High): PT-1048 rising ALT/AST (78 -> 164 -> 295 U/L) + hepatic AE
        if (subject.subject_id === 'PT-1048' && analyte.test_name === 'alt') {
          const altMap: Record<number, number> = { 0: 25, 2: 32, 4: 78, 8: 164, 12: 295 };
          value = altMap[week];
        }
        if (subject.subject_id === 'PT-1048' && analyte.test_name === 'ast') {
          const astMap: Record<number, number> = { 0: 24, 2: 29, 4: 66, 8: 138, 12: 242 };
          value = astMap[week];
        }

        // Planted Anomaly #5 (Medium): PT-1009 creatinine in umol/L
        if (subject.subject_id === 'PT-1009' && week === 4 && analyte.test_name === 'creatinine') {
          value = 84.0;
          unit = 'umol/L';
        }

        // Planted Anomaly #6 (Medium): PT-1033 glucose in mmol/L
        if (subject.subject_id === 'PT-1033' && week === 8 && analyte.test_name === 'glucose') {
          value = 5.4;
          unit = 'mmol/L';
        }

        // Planted Anomaly #9 (Medium): PT-1052 AST rising 44 -> 68 -> 96 U/L
        if (subject.subject_id === 'PT-1052' && analyte.test_name === 'ast') {
          const astTrendMap: Record<number, number> = { 0: 25, 2: 23, 4: 44, 8: 68, 12: 96 };
          value = astTrendMap[week];
        }

        // Planted Anomaly #10 (Low): PT-1041 Week 8 hemoglobin blank/null
        if (subject.subject_id === 'PT-1041' && week === 8 && analyte.test_name === 'hemoglobin') {
          value = null;
        }

        const record: LabRecord = {
          subject_id: subject.subject_id,
          visit_week: week,
          visit_date: visitDate,
          test_name: analyte.test_name,
          value,
          unit,
          source_row: labSourceRow++,
        };
        labs.push(record);

        // Planted Anomaly #11 (Low): PT-1016 exact duplicate Week 4 glucose row
        if (subject.subject_id === 'PT-1016' && week === 4 && analyte.test_name === 'glucose') {
          labs.push({
            ...record,
            source_row: labSourceRow++,
          });
        }
      }
    }
  }

  // 9 Adverse Events including 4 planted AE anomalies (PT-1011, PT-1018, PT-1025, PT-1048)
  const adverse_events: AdverseEventRecord[] = [
    {
      ae_id: 'AE-001',
      subject_id: 'PT-1003',
      ae_term: 'Mild headache',
      start_date: '2026-02-04',
      end_date: '2026-02-06',
      serious: 'N',
      severity: 'mild',
      related: 'N',
      source_row: 2,
    },
    {
      ae_id: 'AE-002',
      subject_id: 'PT-1011',
      ae_term: 'Transient atrial palpitations',
      start_date: '2026-02-18',
      end_date: '2026-02-20',
      serious: 'Y',
      severity: 'mild', // Planted Anomaly #2 (High): serious='Y' + severity='mild'
      related: 'Y',
      source_row: 3,
    },
    {
      ae_id: 'AE-003',
      subject_id: 'PT-1018',
      ae_term: 'Nausea',
      start_date: '2026-03-14',
      end_date: '2026-03-09', // Planted Anomaly #7 (Medium): end_date < start_date
      serious: 'N',
      severity: 'moderate',
      related: 'Y',
      source_row: 4,
    },
    {
      ae_id: 'AE-004',
      subject_id: 'PT-1022',
      ae_term: 'Injection site erythema',
      start_date: '2026-02-22',
      end_date: '2026-02-25',
      serious: 'N',
      severity: 'mild',
      related: 'Y',
      source_row: 5,
    },
    {
      ae_id: 'AE-005',
      subject_id: 'PT-1025',
      ae_term: 'Upper respiratory congestion',
      start_date: '2026-02-02', // Planted Anomaly #8 (Medium): start_date < enrol_date (2026-02-10)
      end_date: '2026-02-08',
      serious: 'N',
      severity: 'mild',
      related: 'N',
      source_row: 6,
    },
    {
      ae_id: 'AE-006',
      subject_id: 'PT-1036',
      ae_term: 'Fatigue',
      start_date: '2026-03-03',
      end_date: '2026-03-07',
      serious: 'N',
      severity: 'mild',
      related: 'N',
      source_row: 7,
    },
    {
      ae_id: 'AE-007',
      subject_id: 'PT-1044',
      ae_term: 'Dizziness',
      start_date: '2026-03-10',
      end_date: '2026-03-11',
      serious: 'N',
      severity: 'moderate',
      related: 'N',
      source_row: 8,
    },
    {
      ae_id: 'AE-008',
      subject_id: 'PT-1048',
      ae_term: 'Hepatic transaminase elevation (suspected hepatotoxicity)',
      start_date: '2026-03-22',
      end_date: '2026-04-08',
      serious: 'Y',
      severity: 'severe', // Planted Anomaly #4 (High): cross-signal with rising ALT/AST
      related: 'Y',
      source_row: 9,
    },
    {
      ae_id: 'AE-009',
      subject_id: 'PT-1055',
      ae_term: 'Seasonal allergic rhinitis',
      start_date: '2026-03-19',
      end_date: '2026-03-25',
      serious: 'N',
      severity: 'mild',
      related: 'N',
      source_row: 10,
    },
  ];

  return { subjects, labs, adverse_events };
}

/**
 * Serializes any of the synthetic sample tables (or an intentional PII test file) to CSV.
 *
 * @param table - Target sample CSV table name.
 * @returns CSV file text and suggested filename.
 */
export function buildSampleCsv(
  table: 'subjects' | 'labs' | 'adverse_events' | 'pii_test',
): { filename: string; content: string } {
  logServerCall('syntheticDataService.buildSampleCsv', { table });
  const data = generateSyntheticDataset();

  if (table === 'pii_test') {
    const content = serializeCsv(
      ['subject_id', 'name', 'dob', 'site_id', 'arm', 'enrol_date'],
      [
        ['PT-9001', 'Jane Synthetic', '1984-05-12', 'SITE-01', 'ClinIQ-100mg', '2026-01-15'],
        ['PT-9002', 'John Prototype', '1979-11-03', 'SITE-02', 'Placebo', '2026-01-16'],
      ],
      false,
    );
    return { filename: 'pii_violation_subjects.csv', content };
  }

  if (table === 'subjects') {
    const content = serializeCsv(
      ['subject_id', 'site_id', 'arm', 'enrol_date', 'age_group', 'sex'],
      data.subjects.map((s) => [s.subject_id, s.site_id, s.arm, s.enrol_date, s.age_group, s.sex]),
      false,
    );
    return { filename: 'subjects.csv', content };
  }

  if (table === 'labs') {
    const content = serializeCsv(
      ['subject_id', 'visit_week', 'visit_date', 'test_name', 'value', 'unit'],
      data.labs.map((l) => [
        l.subject_id,
        l.visit_week,
        l.visit_date,
        l.test_name,
        l.value === null ? '' : l.value,
        l.unit,
      ]),
      false,
    );
    return { filename: 'labs.csv', content };
  }

  const content = serializeCsv(
    ['ae_id', 'subject_id', 'ae_term', 'start_date', 'end_date', 'serious', 'severity', 'related'],
    data.adverse_events.map((ae) => [
      ae.ae_id,
      ae.subject_id,
      ae.ae_term,
      ae.start_date,
      ae.end_date,
      ae.serious,
      ae.severity,
      ae.related,
    ]),
    false,
  );
  return { filename: 'adverse_events.csv', content };
}

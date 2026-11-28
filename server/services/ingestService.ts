/**
 * Clinical CSV Ingestion & HTTP 422 PII Guardrail Service.
 *
 * Feature Overview:
 * Validates incoming CSV payloads (`subjects.csv`, `labs.csv`, `adverse_events.csv`)
 * before any staging or analysis occurs. Any file containing forbidden direct identifier
 * columns (`name`, `dob`, `phone`, `email`, `address`, `ssn`, `mrn`) is immediately
 * rejected with a typed `PiiGuardrailError` mapped to HTTP `422 Unprocessable Entity`.
 * Valid CSVs are transformed into structured clinical domain arrays.
 *
 * Use Cases:
 * 1. PII Rejection Enforcement: Blocking accidental PHI/PII column uploads and reporting
 *    exact offending table and header names back to the Upload UI.
 * 2. Typed Batch Normalization: Parsing arbitrary user-uploaded clinical CSVs into
 *    `SubjectRecord[]`, `LabRecord[]`, and `AdverseEventRecord[]`.
 */

import { SERVER_CONFIG } from '../config/serverConfig';
import {
  AdverseEventRecord,
  LabRecord,
  SubjectRecord,
} from '../types/clinicalTypes';
import { logServerCall } from '../utils/serverLogger';
import { parseCsvText } from './csvParser';

export interface PiiViolationDetail {
  table: string;
  forbidden_columns: string[];
}

/**
 * Typed error raised whenever an uploaded CSV contains direct identifier headers.
 */
export class PiiGuardrailError extends Error {
  public readonly statusCode = SERVER_CONFIG.guardrails.piiRejectionStatusCode;
  public readonly violations: PiiViolationDetail[];

  constructor(violations: PiiViolationDetail[]) {
    const summary = violations
      .map((v) => `${v.table}: [${v.forbidden_columns.join(', ')}]`)
      .join('; ');
    super(
      `PII guardrail rejected upload (HTTP 422). Forbidden direct identifier columns detected — ${summary}. Remove direct identifiers and re-upload de-identified tables.`,
    );
    this.name = 'PiiGuardrailError';
    this.violations = violations;
  }
}

/**
 * Inspects normalized CSV column headers against the centralized forbidden PII blocklist.
 *
 * @param tableName - Name of the uploaded CSV table.
 * @param headers - Lowercase trimmed header array.
 * @returns List of matched forbidden column names (empty if clean).
 */
export function detectForbiddenPiiHeaders(
  tableName: string,
  headers: string[],
): string[] {
  logServerCall('ingestService.detectForbiddenPiiHeaders', {
    tableName,
    headerCount: headers.length,
  });
  const allowedClinical = new Set<string>(
    SERVER_CONFIG.guardrails.allowedClinicalColumns,
  );
  const nameModifiers = new Set<string>(
    SERVER_CONFIG.guardrails.personalNameModifiers,
  );
  const strictBlocklist = new Set<string>(
    SERVER_CONFIG.guardrails.forbiddenPiiColumns.filter((col) => col !== 'name'),
  );
  const extraPiiExact = new Set<string>([
    'date_of_birth',
    'birthdate',
    'birth_date',
    'surname',
    'fullname',
    'firstname',
    'lastname',
    'patientname',
    'subjectname',
    'telephone',
    'mobile',
    'cellphone',
    'street',
    'social_security',
    'medical_record_number',
  ]);
  const found: string[] = [];

  for (const rawHeader of headers) {
    const clean = rawHeader.trim().toLowerCase();
    if (!clean || allowedClinical.has(clean)) {
      continue;
    }
    const tokens = clean.split(/[^a-z0-9]+/).filter(Boolean);

    const isDirectPersonalName =
      clean === 'name' ||
      (tokens.includes('name') && tokens.some((tok) => nameModifiers.has(tok)));

    const isOtherForbiddenPii =
      strictBlocklist.has(clean) ||
      extraPiiExact.has(clean) ||
      tokens.some((tok) => strictBlocklist.has(tok));

    if (isDirectPersonalName || isOtherForbiddenPii) {
      found.push(rawHeader);
    }
  }
  return found;
}

/**
 * Validates and parses all three clinical trial CSV payloads into typed domain records.
 * Throws `PiiGuardrailError` (HTTP 422) if any table contains forbidden PII columns.
 *
 * @param files - Raw CSV strings for subjects, labs, and adverse events.
 * @returns Parsed `subjects`, `labs`, and `adverse_events` arrays.
 */
export function ingestUploadedCsvs(files: {
  subjectsCsv: string;
  labsCsv: string;
  adverseEventsCsv: string;
}): {
  subjects: SubjectRecord[];
  labs: LabRecord[];
  adverse_events: AdverseEventRecord[];
} {
  logServerCall('ingestService.ingestUploadedCsvs', {
    subjectsBytes: files.subjectsCsv.length,
    labsBytes: files.labsCsv.length,
    adverseEventsBytes: files.adverseEventsCsv.length,
  });

  const parsedSubjects = parseCsvText(files.subjectsCsv, 'subjects.csv');
  const parsedLabs = parseCsvText(files.labsCsv, 'labs.csv');
  const parsedAes = parseCsvText(files.adverseEventsCsv, 'adverse_events.csv');

  const violations: PiiViolationDetail[] = [];
  const checkTable = (table: string, headers: string[]) => {
    const hits = detectForbiddenPiiHeaders(table, headers);
    if (hits.length > 0) {
      violations.push({ table, forbidden_columns: hits });
    }
  };

  checkTable('subjects.csv', parsedSubjects.headers);
  checkTable('labs.csv', parsedLabs.headers);
  checkTable('adverse_events.csv', parsedAes.headers);

  if (violations.length > 0) {
    throw new PiiGuardrailError(violations);
  }

  if (parsedSubjects.rows.length === 0 || parsedLabs.rows.length === 0) {
    throw new Error(
      'Uploaded CSVs must include at least subjects.csv and labs.csv with valid header and data rows.',
    );
  }

  const subjects: SubjectRecord[] = parsedSubjects.rows.map((row) => ({
    subject_id: row.values.subject_id || '',
    site_id: row.values.site_id || 'SITE-01',
    arm: row.values.arm || 'Unspecified',
    enrol_date: row.values.enrol_date || '',
    age_group: row.values.age_group || 'Unspecified',
    sex: row.values.sex || 'U',
    source_row: row.source_row,
  }));

  const labs: LabRecord[] = parsedLabs.rows.map((row) => {
    const rawVal = row.values.value ?? '';
    const numericVal = rawVal === '' ? null : Number(rawVal);
    return {
      subject_id: row.values.subject_id || '',
      visit_week: Number(row.values.visit_week ?? 0),
      visit_date: row.values.visit_date || '',
      test_name: (row.values.test_name || '').toLowerCase(),
      value: numericVal !== null && Number.isFinite(numericVal) ? numericVal : null,
      unit: row.values.unit || '',
      source_row: row.source_row,
    };
  });

  const adverse_events: AdverseEventRecord[] = parsedAes.rows.map((row, idx) => {
    const rawSerious = (row.values.serious || 'N').trim().toUpperCase();
    const rawSeverity = (row.values.severity || 'mild').trim().toLowerCase();
    const rawRelated = (row.values.related || 'N').trim().toUpperCase();
    const isTruthyFlag = (val: string) =>
      val === 'Y' || val === 'YES' || val === 'TRUE' || val === '1';
    return {
      ae_id: row.values.ae_id || `AE-${String(idx + 1).padStart(3, '0')}`,
      subject_id: row.values.subject_id || '',
      ae_term: row.values.ae_term || 'Unspecified event',
      start_date: row.values.start_date || '',
      end_date: row.values.end_date || '',
      serious: isTruthyFlag(rawSerious) ? 'Y' : 'N',
      severity:
        rawSeverity === 'severe' || rawSeverity === 'moderate' ? rawSeverity : 'mild',
      related: isTruthyFlag(rawRelated) ? 'Y' : 'N',
      source_row: row.source_row,
    };
  });

  return { subjects, labs, adverse_events };
}

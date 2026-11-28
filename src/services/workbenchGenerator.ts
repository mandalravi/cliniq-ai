/**
 * Deterministic Seeded Clinical Trial Dummy Data Generator, Reconciliation & Export Engine.
 *
 * Feature Overview:
 * Generates a cohesive, cross-linked synthetic clinical trial dataset from any of the
 * three therapeutic study templates (`CLQ-HEP-301`, `CLQ-ONC-204`, `CLQ-CVM-309`) using
 * a deterministic Mulberry32 PRNG seed, configurable subject count (`10`–`120`), and
 * configurable discrepancy rate (`0%`–`35%`):
 *   - **EDC Domains**: `DM` (Demographics), `VS` (Vital Signs), `AE` (Adverse Events),
 *     `EX` (Exposure), `LB` (Laboratory Results), and realistic `EdcDataQuery` items.
 *   - **External Central Lab Vendor Transfers**: Generates matching central laboratory
 *     records with accession numbers, LOINC codes, and controlled discrepancy injection
 *     (`Value Mismatch`, `Unit Mismatch`, `Date Mismatch`, `Missing in EDC`,
 *     `Missing in Vendor`), then computes a side-by-side **EDC vs. Central Lab
 *     Reconciliation** table.
 *   - **Multi-Format Export Bundle**: Serializes the complete Protocol (`.md`), eCRF Spec
 *     (`.json` / `.csv`), EDC domains (`.csv`), Central Lab Transfer & Reconciliation
 *     (`.csv`), and Full Study Bundle (`.json`) with spreadsheet formula-injection safety.
 *   - **ClinIQ AI Analyzer Bridge**: Converts generated DM + LB + AE records directly into
 *     ClinIQ AI's 3-table CSV schema (`subjects.csv`, `labs.csv`, `adverse_events.csv`)
 *     so reviewers can run Gemini 4 detection on any custom-generated trial in one click.
 *
 * Use Cases:
 * 1. Reproducible QA Testing: Regenerating datasets with new seeds and adjustable
 *    discrepancy percentages to stress-test EDC reconciliation and query management.
 * 2. End-to-End Pipeline Validation: Exporting individual CSV/MD/JSON artifacts or
 *    streaming the generated cohort straight into ClinIQ AI's analysis engine.
 */

import {
  CDASH_EDIT_CHECKS,
  CDASH_ECRF_FIELDS,
  STUDY_TEMPLATES,
} from '../data/studyTemplatesData';
import type {
  EdcAeRecord,
  EdcDataQuery,
  EdcDmRecord,
  EdcExRecord,
  EdcLbRecord,
  EdcVsRecord,
  ExportBundleFile,
  LabReconciliationRow,
  ReconciliationStatus,
  StudyTemplateSpec,
  VendorLabTransferRecord,
  WorkbenchConfig,
  WorkbenchDatasetBundle,
} from '../types/workbenchTypes';
import { logFunctionCall } from '../utils/logger';

const VISIT_SCHEDULE = [
  { num: 1, name: 'Day 1 (Baseline)', offsetDays: 0 },
  { num: 2, name: 'Week 2', offsetDays: 14 },
  { num: 3, name: 'Week 4', offsetDays: 28 },
  { num: 4, name: 'Week 8', offsetDays: 56 },
  { num: 5, name: 'Week 12', offsetDays: 84 },
];

const RACES = [
  'WHITE',
  'ASIAN',
  'BLACK OR AFRICAN AMERICAN',
  'MULTIPLE',
  'OTHER',
];

const COUNTRIES = ['USA', 'GBR', 'DEU', 'JPN'];

/**
 * Deterministic Mulberry32 pseudo-random number generator returning floats in `[0, 1)`.
 *
 * @param seed - Integer PRNG seed.
 * @returns Stateful PRNG function.
 */
function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state += 0x6d2b79f5;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t ^= t + Math.imul(t ^ (t >>> 7), 61 | t);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/**
 * Generates an approximately normal random value via Box-Muller transform.
 *
 * @param rng - Seeded PRNG function.
 * @param mean - Target mean.
 * @param sd - Standard deviation.
 * @returns Sampled floating-point value.
 */
function sampleNormal(rng: () => number, mean: number, sd: number): number {
  const u1 = Math.max(1e-7, rng());
  const u2 = rng();
  const z = Math.sqrt(-2 * Math.log(u1)) * Math.cos(2 * Math.PI * u2);
  return mean + z * sd;
}

/**
 * Adds a specified number of calendar days to an ISO `YYYY-MM-DD` date string.
 *
 * @param baseIso - Base date (`YYYY-MM-DD`).
 * @param days - Signed integer day offset.
 * @returns Resulting ISO date string.
 */
function addDays(baseIso: string, days: number): string {
  const d = new Date(`${baseIso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

/**
 * Rounds a number cleanly to the requested decimal places.
 *
 * @param n - Raw number.
 * @param decimals - Decimal precision.
 * @returns Rounded number.
 */
function roundTo(n: number, decimals: number): number {
  const factor = Math.pow(10, decimals);
  return Math.round(n * factor) / factor;
}

/**
 * Escapes a value into a formula-safe RFC-4180 CSV cell.
 *
 * @param val - Raw cell value.
 * @returns Formula-neutralized CSV cell string.
 */
export function escapeWorkbenchCsvCell(
  val: string | number | boolean | null | undefined,
): string {
  let str = val === null || val === undefined ? '' : String(val);
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  if (/[",\n\r]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

/**
 * Converts an array of flat records into a formula-safe CSV document.
 *
 * @param rows - Array of record objects.
 * @returns UTF-8 CSV text string.
 */
export function recordsToCsv<T extends object>(rows: T[]): string {
  if (rows.length === 0) return '';
  const headers = Object.keys(rows[0] as Record<string, unknown>);
  const lines = [headers.map(escapeWorkbenchCsvCell).join(',')];
  for (const row of rows) {
    const rec = row as Record<string, unknown>;
    lines.push(
      headers
        .map((h) =>
          escapeWorkbenchCsvCell(
            rec[h] as string | number | boolean | null | undefined,
          ),
        )
        .join(','),
    );
  }
  return lines.join('\n');
}

/**
 * Generates a full Clinical Trial Protocol Markdown document for a study template.
 *
 * @param template - Active `StudyTemplateSpec`.
 * @param config - Active generator configuration.
 * @returns Formatted Protocol Markdown string.
 */
export function buildProtocolMarkdown(
  template: StudyTemplateSpec,
  config: WorkbenchConfig,
): string {
  const soaHeader =
    '| Assessment | Category | CDASH | Screening | Day 1 | Week 2 | Week 4 | Week 8 | Week 12 | Follow-Up |\n' +
    '| --- | --- | --- | :---: | :---: | :---: | :---: | :---: | :---: | :---: |';
  const soaRows = template.scheduleOfAssessments
    .map(
      (r) =>
        `| ${r.assessment} | ${r.category} | \`${r.cdashDomain}\` | ${r.screening} | ${r.day1} | ${r.week2} | ${r.week4} | ${r.week8} | ${r.week12} | ${r.followUp} |`,
    )
    .join('\n');

  const stopRows = template.stoppingRules
    .map(
      (s) =>
        `- **${s.ruleId} — ${s.title}** (*Escalation: ${s.escalationWindow}*)\n  - **Trigger:** ${s.triggerCondition}\n  - **Required Action:** ${s.requiredAction}`,
    )
    .join('\n');

  return [
    `# Clinical Trial Protocol — ${template.protocolId}`,
    '',
    `**Full Title:** ${template.fullTitle}  `,
    `**Therapeutic Area:** ${template.therapeuticArea} | **Phase:** ${template.phase}  `,
    `**Sponsor:** ${template.sponsor}  `,
    `**Synthetic Cohort Config:** ${config.subjectCount} Subjects · Discrepancy Rate ${config.discrepancyRatePct}% · Seed \`${config.seed}\`  `,
    '**Notice:** *Concept prototype - synthetic data only. Not for clinical decision-making.*',
    '',
    '---',
    '',
    '## 1. Protocol Synopsis',
    `- **Investigational Product:** ${template.investigationalProduct} (${template.routeAndDose})`,
    `- **Comparator:** ${template.comparator}`,
    `- **Study Design:** ${template.studyDesignSummary}`,
    `- **Treatment Arms:** ${template.arms.map((a) => `${a.label} (\`${a.code}\`)`).join(' vs. ')}`,
    `- **Primary Endpoint:** ${template.primaryEndpoint}`,
    '- **Secondary Endpoints:**',
    ...template.secondaryEndpoints.map((e) => `  - ${e}`),
    '',
    '## 2. Eligibility Criteria',
    '### Inclusion Criteria',
    ...template.inclusionCriteria.map((c, idx) => `${idx + 1}. ${c}`),
    '',
    '### Exclusion Criteria',
    ...template.exclusionCriteria.map((c, idx) => `${idx + 1}. ${c}`),
    '',
    '## 3. Schedule of Assessments (SoA)',
    soaHeader,
    soaRows,
    '',
    '## 4. Safety Stopping & Dosing Hold Rules',
    stopRows,
  ].join('\n');
}

/**
 * Generates a complete, cross-linked synthetic clinical trial workbench bundle including
 * EDC domains (`DM`, `VS`, `AE`, `EX`, `LB`), interactive Data Queries, External Central
 * Lab Vendor Transfers, and Side-by-Side EDC Reconciliation.
 *
 * @param config - Template ID, subject count, discrepancy rate (%), and PRNG seed.
 * @returns Complete `WorkbenchDatasetBundle`.
 */
export function generateWorkbenchBundle(
  config: WorkbenchConfig,
): WorkbenchDatasetBundle {
  logFunctionCall('workbenchGenerator.generateWorkbenchBundle', {
    templateId: config.templateId,
    subjectCount: config.subjectCount,
    discrepancyRatePct: config.discrepancyRatePct,
    seed: config.seed,
  });

  const template = STUDY_TEMPLATES[config.templateId];
  const rng = createSeededRng(config.seed);
  const discProb = Math.max(0, Math.min(0.45, config.discrepancyRatePct / 100));
  const transferBatchId = `CLAB-${template.protocolId}-${String(config.seed).slice(-4).padStart(4, '0')}`;

  const dm: EdcDmRecord[] = [];
  const vs: EdcVsRecord[] = [];
  const ae: EdcAeRecord[] = [];
  const ex: EdcExRecord[] = [];
  const lb: EdcLbRecord[] = [];
  const queries: EdcDataQuery[] = [];
  const vendorLabs: VendorLabTransferRecord[] = [];
  const reconciliation: LabReconciliationRow[] = [];

  let aeSeq = 1;
  let exSeq = 1;
  let querySeq = 1;
  let reconSeq = 1;
  let accessionSeq = 10001;

  const nextQueryId = () => `QRY-${String(querySeq++).padStart(4, '0')}`;

  for (let i = 0; i < config.subjectCount; i += 1) {
    const subjid = `PT-${2001 + i}`;
    const siteId = template.sites[i % template.sites.length];
    const arm = template.arms[i % template.arms.length];
    const enrolDate = addDays('2026-01-05', Math.floor(rng() * 35));
    const age = Math.floor(28 + rng() * 44);
    const sex: 'F' | 'M' = rng() < 0.52 ? 'F' : 'M';
    const statusRoll = rng();
    const status: EdcDmRecord['STATUS'] =
      statusRoll < 0.08
        ? 'Discontinued'
        : statusRoll < 0.65
          ? 'Active'
          : 'Completed';

    dm.push({
      STUDYID: template.protocolId,
      SITEID: siteId,
      SUBJID: subjid,
      USUBJID: `${template.protocolId}-${siteId}-${subjid}`,
      ARMCD: arm.code,
      ARM: arm.label,
      RFICDTC: enrolDate,
      AGE: age,
      AGEU: 'YEARS',
      SEX: sex,
      RACE: RACES[Math.floor(rng() * RACES.length)],
      COUNTRY: COUNTRIES[i % COUNTRIES.length],
      STATUS: status,
    });

    // Exposure (EX) record
    const adherenceRaw = roundTo(
      rng() < discProb * 0.45 ? 64 + rng() * 14 : 88 + rng() * 12,
      1,
    );
    const exStart = addDays(enrolDate, 1);
    const exEnd = addDays(exStart, status === 'Discontinued' ? 42 : 84);
    const doseMg =
      arm.code === 'PLACEBO'
        ? 0
        : template.id === 'hepatology'
          ? 80
          : template.id === 'oncology'
            ? 150
            : 20;

    ex.push({
      STUDYID: template.protocolId,
      SITEID: siteId,
      SUBJID: subjid,
      EXID: `EX-${String(exSeq++).padStart(4, '0')}`,
      EXTRT: arm.label,
      EXDOSE: doseMg,
      EXDOSU: 'mg',
      EXROUTE: 'ORAL',
      EXSTDTC: exStart,
      EXENDTC: exEnd,
      ADHERENCE_PCT: adherenceRaw,
    });

    if (adherenceRaw < 80) {
      queries.push({
        queryId: nextQueryId(),
        domain: 'EX',
        subjectId: subjid,
        siteId,
        visit: 'Week 8',
        field: 'ADHERENCE_PCT',
        severity: 'Medium',
        status: 'Open',
        openedAt: addDays(exStart, 58),
        ruleRef: 'EC-EX-02',
        message: `Reported pill-count adherence (${adherenceRaw}%) is below protocol threshold (80%). Verify dosing diary.`,
        siteResponse: '',
        resolvedBy: '',
      });
    }

    // Subject-specific baseline vitals & optional rising safety trend
    const baseSys = Math.round(118 + rng() * 24);
    const baseDia = Math.round(72 + rng() * 14);
    const baseWeight = roundTo(64 + rng() * 28, 1);
    const hasSafetyTrend = i % 11 === 2 && arm.code !== 'PLACEBO';

    for (const v of VISIT_SCHEDULE) {
      const visitDate = addDays(enrolDate, v.offsetDays);

      // Vital signs (VS)
      let sysbp = Math.round(baseSys + sampleNormal(rng, 0, 5));
      let diabp = Math.round(baseDia + sampleNormal(rng, 0, 3.5));
      const pulse = Math.round(68 + sampleNormal(rng, 0, 7));
      const tempC = roundTo(36.6 + sampleNormal(rng, 0, 0.35), 1);
      const weightKg = roundTo(baseWeight + sampleNormal(rng, 0, 0.8), 1);

      // Occasional VS discrepancy (BP inversion)
      if (v.num === 3 && rng() < discProb * 0.25) {
        const tmp = sysbp;
        sysbp = diabp - 4;
        diabp = tmp;
        queries.push({
          queryId: nextQueryId(),
          domain: 'VS',
          subjectId: subjid,
          siteId,
          visit: v.name,
          field: 'SYSBP / DIABP',
          severity: 'High',
          status: 'Open',
          openedAt: addDays(visitDate, 2),
          ruleRef: 'EC-VS-01',
          message: `Systolic BP (${sysbp} mmHg) is less than Diastolic BP (${diabp} mmHg). Confirm source transcription.`,
          siteResponse: '',
          resolvedBy: '',
        });
      }

      vs.push({
        STUDYID: template.protocolId,
        SITEID: siteId,
        SUBJID: subjid,
        VISITNUM: v.num,
        VISIT: v.name,
        VSDTC: visitDate,
        SYSBP: sysbp,
        DIABP: diabp,
        PULSE: pulse,
        TEMP_C: tempC,
        WEIGHT_KG: weightKg,
      });

      // Labs (LB) + External Central Lab Transfer + Side-by-Side Reconciliation
      for (const spec of template.labPanel) {
        const specimenId = `SPEC-${subjid.slice(3)}-V${v.num}-${spec.testCode}`;
        const decimals = spec.normalHigh <= 20 ? 2 : 1;
        let trueVal = Math.max(
          roundTo(spec.normalLow * 0.5, decimals),
          roundTo(sampleNormal(rng, spec.mean, spec.sd), decimals),
        );

        // Inject realistic progressive elevation on primary safety analyte for trend subjects
        if (hasSafetyTrend && spec === template.labPanel[0]) {
          const multiplier = 1 + v.num * 0.85;
          trueVal = roundTo(spec.normalHigh * multiplier, decimals);
        }

        const flagInd: EdcLbRecord['LBNRIND'] =
          trueVal >= spec.criticalHigh
            ? 'CRITICAL'
            : trueVal > spec.normalHigh
              ? 'HIGH'
              : trueVal < spec.normalLow
                ? 'LOW'
                : 'NORMAL';

        // Decide whether this lab record carries a vendor-vs-EDC reconciliation discrepancy
        const discRoll = rng();
        let reconStatus: ReconciliationStatus = 'Matched';
        let edcRecordPresent = true;
        let vendorRecordPresent = true;
        let edcVal = trueVal;
        let edcUnit = spec.unit;
        let edcDate = visitDate;
        const vendorVal = trueVal;
        const vendorUnit = spec.unit;
        const vendorDate = visitDate;
        let deltaDescription = 'Exact match on value, unit, and collection date.';

        if (discRoll < discProb * 0.42) {
          const subType = rng();
          if (subType < 0.36) {
            reconStatus = 'Value Mismatch';
            edcVal = roundTo(trueVal * (rng() < 0.5 ? 1.24 : 0.78), decimals);
            deltaDescription = `EDC value (${edcVal}) differs from Central Lab (${vendorVal} ${vendorUnit}).`;
          } else if (subType < 0.62) {
            reconStatus = 'Unit Mismatch';
            edcUnit = spec.altWrongUnit;
            deltaDescription = `EDC unit (${edcUnit}) does not match canonical Central Lab unit (${vendorUnit}).`;
          } else if (subType < 0.8) {
            reconStatus = 'Date Mismatch';
            edcDate = addDays(visitDate, 2);
            deltaDescription = `EDC collection date (${edcDate}) differs from Central Lab (${vendorDate}).`;
          } else if (subType < 0.92) {
            reconStatus = 'Missing in EDC';
            edcRecordPresent = false;
            deltaDescription = `Central Lab transferred ${vendorVal} ${vendorUnit}, but no matching EDC LB entry exists.`;
          } else {
            reconStatus = 'Missing in Vendor';
            vendorRecordPresent = false;
            deltaDescription = `EDC logged ${edcVal} ${edcUnit}, but specimen was absent from Central Lab batch ${transferBatchId}.`;
          }
        }

        if (edcRecordPresent) {
          lb.push({
            STUDYID: template.protocolId,
            SITEID: siteId,
            SUBJID: subjid,
            VISITNUM: v.num,
            VISIT: v.name,
            LBDTC: edcDate,
            SPECIMEN_ID: specimenId,
            LBTESTCD: spec.testCode,
            LBTEST: spec.testName,
            LBORRES: edcVal,
            LBORRESU: edcUnit,
            LBNRLO: spec.normalLow,
            LBNRHI: spec.normalHigh,
            LBNRIND: flagInd,
          });
        }

        if (vendorRecordPresent) {
          vendorLabs.push({
            TRANSFER_BATCH_ID: transferBatchId,
            VENDOR_NAME: 'GlobalCentral BioLabs Inc.',
            ACCESSION_ID: `ACC-${accessionSeq++}`,
            SPECIMEN_ID: specimenId,
            SUBJID: subjid,
            SITEID: siteId,
            VISIT: v.name,
            COLLECTION_DATE: vendorDate,
            LOINC: spec.loincCode,
            TESTCD: spec.testCode,
            TEST_NAME: spec.testName,
            RESULT_VALUE: vendorVal,
            RESULT_UNIT: vendorUnit,
            REF_LOW: spec.normalLow,
            REF_HIGH: spec.normalHigh,
            REPORTED_AT: addDays(vendorDate, 1),
          });
        }

        let linkedQueryId: string | null = null;
        if (reconStatus !== 'Matched' && queries.length < config.subjectCount * 2) {
          linkedQueryId = nextQueryId();
          queries.push({
            queryId: linkedQueryId,
            domain: 'LB',
            subjectId: subjid,
            siteId,
            visit: v.name,
            field: `${spec.testCode} (${reconStatus})`,
            severity:
              reconStatus === 'Value Mismatch' || reconStatus === 'Missing in EDC'
                ? 'High'
                : 'Medium',
            status: rng() < 0.25 ? 'Answered' : 'Open',
            openedAt: addDays(visitDate, 3),
            ruleRef: 'RECON-LB-01',
            message: deltaDescription,
            siteResponse:
              rng() < 0.25
                ? 'Site coordinator notified; verifying paper lab requisition.'
                : '',
            resolvedBy: '',
          });
        }

        reconciliation.push({
          reconId: `REC-${String(reconSeq++).padStart(5, '0')}`,
          subjectId: subjid,
          siteId,
          visit: v.name,
          testCode: spec.testCode,
          testName: spec.testName,
          specimenId,
          edcValue: edcRecordPresent ? edcVal : null,
          edcUnit: edcRecordPresent ? edcUnit : null,
          edcDate: edcRecordPresent ? edcDate : null,
          vendorValue: vendorRecordPresent ? vendorVal : null,
          vendorUnit: vendorRecordPresent ? vendorUnit : null,
          vendorDate: vendorRecordPresent ? vendorDate : null,
          status: reconStatus,
          deltaDescription,
          reconciled: reconStatus === 'Matched',
          linkedQueryId,
        });
      }
    }

    // Adverse Events (AE) — higher rate for trend subjects
    if (hasSafetyTrend || rng() < 0.32) {
      const aeSpec = hasSafetyTrend
        ? template.aeTerms[0]
        : template.aeTerms[Math.floor(rng() * template.aeTerms.length)];
      const startOffset = hasSafetyTrend ? 48 : Math.floor(5 + rng() * 55);
      const aeStart = addDays(enrolDate, startOffset);
      let aeEnd = addDays(aeStart, Math.floor(4 + rng() * 16));
      let sev: EdcAeRecord['AESEV'] = hasSafetyTrend
        ? 'Severe'
        : rng() < 0.55
          ? 'Mild'
          : 'Moderate';
      let ser: 'Y' | 'N' = hasSafetyTrend ? 'Y' : rng() < 0.14 ? 'Y' : 'N';

      // Inject controlled AE discrepancy (date inversion or serious + mild)
      if (!hasSafetyTrend && rng() < discProb * 0.55) {
        if (rng() < 0.5) {
          aeEnd = addDays(aeStart, -3);
          queries.push({
            queryId: nextQueryId(),
            domain: 'AE',
            subjectId: subjid,
            siteId,
            visit: 'Unscheduled',
            field: 'AEENDTC',
            severity: 'High',
            status: 'Open',
            openedAt: addDays(aeStart, 2),
            ruleRef: 'EC-AE-01',
            message: `AE end date (${aeEnd}) precedes AE start date (${aeStart}) for "${aeSpec.term}".`,
            siteResponse: '',
            resolvedBy: '',
          });
        } else {
          ser = 'Y';
          sev = 'Mild';
          queries.push({
            queryId: nextQueryId(),
            domain: 'AE',
            subjectId: subjid,
            siteId,
            visit: 'Unscheduled',
            field: 'AESER / AESEV',
            severity: 'Medium',
            status: 'Open',
            openedAt: addDays(aeStart, 2),
            ruleRef: 'EC-AE-02',
            message: `Event "${aeSpec.term}" marked Serious (Y) with Mild severity. Verify SAE seriousness criteria.`,
            siteResponse: '',
            resolvedBy: '',
          });
        }
      }

      ae.push({
        STUDYID: template.protocolId,
        SITEID: siteId,
        SUBJID: subjid,
        AEID: `AE-${String(aeSeq++).padStart(4, '0')}`,
        AETERM: aeSpec.term,
        AEBODSYS: aeSpec.soc,
        AESTDTC: aeStart,
        AEENDTC: aeEnd,
        AESEV: sev,
        AESER: ser,
        AEREL: aeSpec.typicalRelated ? 'Related' : 'Not Related',
        AEOUT: hasSafetyTrend ? 'Recovering' : 'Recovered',
      });
    }
  }

  return {
    config,
    template,
    generatedAtIso: new Date().toISOString(),
    transferBatchId,
    dm,
    vs,
    ae,
    ex,
    lb,
    queries,
    vendorLabs,
    reconciliation,
  };
}

/**
 * Compiles all exportable CSV, Markdown, and JSON files for the Export Bundle tab.
 *
 * @param bundle - Generated `WorkbenchDatasetBundle`.
 * @returns Array of `ExportBundleFile` specs ready for preview or download.
 */
export function buildExportBundleFiles(
  bundle: WorkbenchDatasetBundle,
): ExportBundleFile[] {
  logFunctionCall('workbenchGenerator.buildExportBundleFiles', {
    protocolId: bundle.template.protocolId,
    subjects: bundle.dm.length,
  });

  const slug = bundle.template.protocolId.toLowerCase();
  const protocolMd = buildProtocolMarkdown(bundle.template, bundle.config);
  const mismatchedCount = bundle.reconciliation.filter(
    (r) => r.status !== 'Matched',
  ).length;

  return [
    {
      id: 'protocol_md',
      filename: `${slug}_protocol.md`,
      artifactGroup: 'Protocol',
      format: 'md',
      description:
        'Complete Clinical Trial Protocol with Synopsis, Eligibility Criteria, Schedule of Assessments, and Safety Stopping Rules.',
      recordCountLabel: `${bundle.template.scheduleOfAssessments.length} SoA rows · ${bundle.template.stoppingRules.length} stopping rules`,
      content: protocolMd,
    },
    {
      id: 'ecrf_spec_json',
      filename: `${slug}_ecrf_specification.json`,
      artifactGroup: 'eCRF',
      format: 'json',
      description:
        'CDASH-aligned eCRF Specification with field metadata, codelists, ranges, and hard/soft edit-check definitions.',
      recordCountLabel: `${CDASH_ECRF_FIELDS.length} fields · ${CDASH_EDIT_CHECKS.length} edit checks`,
      content: JSON.stringify(
        {
          protocol_id: bundle.template.protocolId,
          standard: 'CDISC CDASH v2.2 Aligned',
          fields: CDASH_ECRF_FIELDS,
          edit_checks: CDASH_EDIT_CHECKS,
        },
        null,
        2,
      ),
    },
    {
      id: 'ecrf_spec_csv',
      filename: `${slug}_ecrf_variables.csv`,
      artifactGroup: 'eCRF',
      format: 'csv',
      description: 'Tabular CDASH variable dictionary for database build teams.',
      recordCountLabel: `${CDASH_ECRF_FIELDS.length} variables`,
      content: recordsToCsv(
        CDASH_ECRF_FIELDS.map((f) => ({
          FIELD_ID: f.fieldId,
          DOMAIN: f.domain,
          CDASH_VAR: f.cdashVariable,
          LABEL: f.label,
          TYPE: f.dataType,
          REQUIRED: f.required ? 'Y' : 'N',
          UNIT: f.unit ?? '',
          CODELIST_OR_RANGE: f.codelist
            ? f.codelist.join('|')
            : f.min !== undefined
              ? `${f.min}..${f.max}`
              : '',
          HELP_TEXT: f.helpText,
        })),
      ),
    },
    {
      id: 'edc_dm_csv',
      filename: `${slug}_edc_dm.csv`,
      artifactGroup: 'EDC Domains',
      format: 'csv',
      description: 'EDC Demographics (DM) subject enrollment and arm allocation records.',
      recordCountLabel: `${bundle.dm.length} subjects`,
      content: recordsToCsv(bundle.dm),
    },
    {
      id: 'edc_vs_csv',
      filename: `${slug}_edc_vs.csv`,
      artifactGroup: 'EDC Domains',
      format: 'csv',
      description: 'EDC Vital Signs (VS) longitudinal blood pressure, pulse, temperature, and weight.',
      recordCountLabel: `${bundle.vs.length} rows`,
      content: recordsToCsv(bundle.vs),
    },
    {
      id: 'edc_ae_csv',
      filename: `${slug}_edc_ae.csv`,
      artifactGroup: 'EDC Domains',
      format: 'csv',
      description: 'EDC Adverse Events (AE) with severity, seriousness, causality, and outcome.',
      recordCountLabel: `${bundle.ae.length} events`,
      content: recordsToCsv(bundle.ae),
    },
    {
      id: 'edc_ex_csv',
      filename: `${slug}_edc_ex.csv`,
      artifactGroup: 'EDC Domains',
      format: 'csv',
      description: 'EDC Study Drug Exposure (EX) dosing and pill-count adherence logs.',
      recordCountLabel: `${bundle.ex.length} records`,
      content: recordsToCsv(bundle.ex),
    },
    {
      id: 'edc_lb_csv',
      filename: `${slug}_edc_lb.csv`,
      artifactGroup: 'EDC Domains',
      format: 'csv',
      description: 'EDC Laboratory Results (LB) across Baseline through Week 12.',
      recordCountLabel: `${bundle.lb.length} lab rows`,
      content: recordsToCsv(bundle.lb),
    },
    {
      id: 'edc_queries_csv',
      filename: `${slug}_edc_data_queries.csv`,
      artifactGroup: 'EDC Domains',
      format: 'csv',
      description: 'Interactive EDC Data Queries register with status, severity, and site responses.',
      recordCountLabel: `${bundle.queries.length} queries`,
      content: recordsToCsv(bundle.queries),
    },
    {
      id: 'vendor_lab_csv',
      filename: `${slug}_central_lab_transfer.csv`,
      artifactGroup: 'Central Lab',
      format: 'csv',
      description: `External Central Lab Vendor Transfer (${bundle.transferBatchId}) with accession IDs and LOINC codes.`,
      recordCountLabel: `${bundle.vendorLabs.length} vendor rows`,
      content: recordsToCsv(bundle.vendorLabs),
    },
    {
      id: 'lab_recon_csv',
      filename: `${slug}_edc_lab_reconciliation.csv`,
      artifactGroup: 'Central Lab',
      format: 'csv',
      description: 'Side-by-side EDC vs. Central Lab reconciliation audit listing matched and discrepant specimens.',
      recordCountLabel: `${mismatchedCount} discrepancies / ${bundle.reconciliation.length} total`,
      content: recordsToCsv(bundle.reconciliation),
    },
    {
      id: 'full_bundle_json',
      filename: `${slug}_complete_study_bundle.json`,
      artifactGroup: 'Full Bundle',
      format: 'json',
      description: 'Complete machine-readable JSON archive containing Protocol metadata, EDC domains, Queries, Vendor Transfer, and Reconciliation.',
      recordCountLabel: `Seed ${bundle.config.seed} · All 4 artifacts`,
      content: JSON.stringify(bundle, null, 2),
    },
  ];
}

/**
 * Converts a generated `WorkbenchDatasetBundle` into ClinIQ AI's 3-table ingestion CSV
 * payloads (`subjectsCsv`, `labsCsv`, `adverseEventsCsv`) so users can launch a full
 * Gemini 4 clinical quality run directly from the Workbench.
 *
 * @param bundle - Generated `WorkbenchDatasetBundle`.
 * @returns Three CSV strings plus a descriptive source label.
 */
export function convertBundleToCliniqAnalyzerCsvs(bundle: WorkbenchDatasetBundle): {
  subjectsCsv: string;
  labsCsv: string;
  adverseEventsCsv: string;
  sourceLabel: string;
} {
  logFunctionCall('workbenchGenerator.convertBundleToCliniqAnalyzerCsvs', {
    protocolId: bundle.template.protocolId,
    subjects: bundle.dm.length,
  });

  const subjectsCsv = recordsToCsv(
    bundle.dm.map((d) => ({
      subject_id: d.SUBJID,
      site_id: d.SITEID,
      arm: d.ARMCD,
      enrol_date: d.RFICDTC,
      age_group: `${Math.floor(d.AGE / 10) * 10}-${Math.floor(d.AGE / 10) * 10 + 9}`,
      sex: d.SEX,
    })),
  );

  const visitNumToWeek: Record<number, number> = {
    1: 0,
    2: 2,
    3: 4,
    4: 8,
    5: 12,
  };

  const testCodeMap: Record<string, string> = {
    ALT: 'alt',
    AST: 'ast',
    BILI: 'bilirubin',
    HGB: 'hemoglobin',
    K: 'potassium',
    ANC: 'anc',
    PLT: 'platelets',
    CREAT: 'creatinine',
    NTPROBNP: 'ntprobnp',
  };

  const labsCsv = recordsToCsv(
    bundle.lb.map((l) => ({
      subject_id: l.SUBJID,
      visit_week: visitNumToWeek[l.VISITNUM] ?? 0,
      visit_date: l.LBDTC,
      test_name: testCodeMap[l.LBTESTCD] ?? l.LBTESTCD.toLowerCase(),
      value: l.LBORRES,
      unit: l.LBORRESU,
    })),
  );

  const adverseEventsCsv = recordsToCsv(
    bundle.ae.map((a) => ({
      ae_id: a.AEID,
      subject_id: a.SUBJID,
      ae_term: a.AETERM,
      start_date: a.AESTDTC,
      end_date: a.AEENDTC,
      serious: a.AESER === 'Y' ? 'true' : 'false',
      severity: a.AESEV,
      related: a.AEREL === 'Not Related' ? 'false' : 'true',
    })),
  );

  return {
    subjectsCsv,
    labsCsv,
    adverseEventsCsv,
    sourceLabel: `${bundle.template.protocolId} (${bundle.dm.length} Subj · Seed ${bundle.config.seed})`,
  };
}

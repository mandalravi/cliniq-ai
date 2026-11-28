/**
 * CDASH-Aligned eCRF Specification & Live Edit-Check Form Tester.
 *
 * Feature Overview:
 * Renders Artifact 2 of the ClinIQ AI Trial Data Workbench:
 *   - **Domain Switcher (`DM`, `VS`, `AE`, `EX`, `LB`)**: Displays the complete CDASH v2.2
 *     variable specification table (variable name, label, data type, required status, unit,
 *     codelist or numeric bounds, and clinical capture guidance).
 *   - **Live Interactive eCRF Edit-Check Tester**: Lets data managers enter or modify field
 *     values for the active domain—or toggle between one-click **"Load Clean Sample"** and
 *     **"Load Failing Sample"** presets—and immediately evaluates every `Hard Stop` and
 *     `Soft Query` edit check (`EC-DM-01` through `EC-LB-02`), required-field validation,
 *     and range constraints in real time.
 *
 * Use Cases:
 * 1. UAT & Database Build Verification: Verifying CDASH variable rules and edit-check
 *    expressions before study database lock.
 * 2. Training Site Coordinators: Demonstrating how Hard Stop blockers differ from Soft
 *    Query advisories on live electronic CRF inputs.
 */

import { AlertTriangle, CheckCircle2, Download, ShieldX } from 'lucide-react';
import { useMemo, useState } from 'react';
import {
  CDASH_EDIT_CHECKS,
  CDASH_ECRF_FIELDS,
} from '../../data/studyTemplatesData';
import type {
  EdcDomainCode,
  StudyTemplateSpec,
} from '../../types/workbenchTypes';
import { logFunctionCall } from '../../utils/logger';

interface EcrfSpecArtifactTabProps {
  template: StudyTemplateSpec;
  onDownloadFile: (filename: string, content: string, mimeType: string) => void;
}

const DOMAIN_META: Record<EdcDomainCode, { title: string; subtitle: string }> = {
  DM: { title: 'DM · Demographics', subtitle: 'Subject eligibility, consent, and arm assignment' },
  VS: { title: 'VS · Vital Signs', subtitle: 'Sitting blood pressure, pulse, temperature, and weight' },
  AE: { title: 'AE · Adverse Events', subtitle: 'Verbatim terms, onset/end dates, CTCAE severity, and SAE flags' },
  EX: { title: 'EX · Exposure', subtitle: 'Administered study drug dose, period dates, and pill adherence' },
  LB: { title: 'LB · Laboratory', subtitle: 'CDISC lab test codes, results, canonical units, and collection dates' },
};

const CANONICAL_LAB_UNITS: Record<string, string> = {
  ALT: 'U/L',
  AST: 'U/L',
  BILI: 'mg/dL',
  HGB: 'g/dL',
  K: 'mmol/L',
  ANC: '10^9/L',
  PLT: '10^9/L',
  CREAT: 'mg/dL',
  NTPROBNP: 'pg/mL',
};

const CLEAN_PRESETS: Record<EdcDomainCode, Record<string, string>> = {
  DM: {
    SUBJID: 'PT-2001',
    RFICDTC: '2026-01-12',
    AGE: '54',
    SEX: 'F',
    ARMCD: 'CLQ412_80',
  },
  VS: {
    SYSBP: '126',
    DIABP: '78',
    PULSE: '72',
    TEMP_C: '36.7',
    WEIGHT_KG: '74.5',
  },
  AE: {
    AETERM: 'Nausea',
    AESTDTC: '2026-02-04',
    AEENDTC: '2026-02-09',
    AESEV: 'Moderate',
    AESER: 'N',
  },
  EX: {
    EXDOSE: '80',
    EXSTDTC: '2026-01-13',
    EXENDTC: '2026-04-07',
    ADHERENCE_PCT: '96.5',
  },
  LB: {
    LBTESTCD: 'ALT',
    LBORRES: '42',
    LBORRESU: 'U/L',
    LBDTC: '2026-02-10',
  },
};

const FAILING_PRESETS: Record<EdcDomainCode, Record<string, string>> = {
  DM: {
    SUBJID: 'JOHN DOE',
    RFICDTC: '2026-01-12',
    AGE: '14',
    SEX: 'M',
    ARMCD: 'CLQ412_80',
  },
  VS: {
    SYSBP: '76',
    DIABP: '124',
    PULSE: '74',
    TEMP_C: '40.4',
    WEIGHT_KG: '78.0',
  },
  AE: {
    AETERM: 'ALT increased',
    AESTDTC: '2026-02-18',
    AEENDTC: '2026-02-12',
    AESEV: 'Mild',
    AESER: 'Y',
  },
  EX: {
    EXDOSE: '80',
    EXSTDTC: '2026-03-10',
    EXENDTC: '2026-03-01',
    ADHERENCE_PCT: '62.0',
  },
  LB: {
    LBTESTCD: 'ALT',
    LBORRES: '-18',
    LBORRESU: 'IU/mL',
    LBDTC: '2026-02-10',
  },
};

interface EvaluatedCheckResult {
  checkId: string;
  severity: 'Hard Stop' | 'Soft Query';
  targetField: string;
  description: string;
  expressionSummary: string;
  passed: boolean;
  detail: string;
}

/**
 * Evaluates all CDASH edit checks and required-field constraints for a given domain form.
 *
 * @param domain - Active `EdcDomainCode`.
 * @param values - Current live form input values keyed by `cdashVariable`.
 * @returns List of evaluated check outcomes.
 */
function evaluateDomainEditChecks(
  domain: EdcDomainCode,
  values: Record<string, string>,
): EvaluatedCheckResult[] {
  const domainChecks = CDASH_EDIT_CHECKS.filter((c) => c.domain === domain);
  const results: EvaluatedCheckResult[] = [];

  for (const check of domainChecks) {
    let passed = true;
    let detail = 'Validation passed.';

    switch (check.checkId) {
      case 'EC-DM-01': {
        const age = Number(values.AGE);
        passed = !Number.isNaN(age) && age >= 18 && age <= 85;
        detail = passed
          ? `AGE=${age} satisfies protocol adult eligibility (18–85).`
          : `AGE=${values.AGE || 'blank'} violates eligibility range 18–85 years.`;
        break;
      }
      case 'EC-DM-02': {
        const subjid = (values.SUBJID ?? '').trim();
        passed = /^PT-\d{4}$/.test(subjid);
        detail = passed
          ? `SUBJID "${subjid}" matches de-identified protocol ID format.`
          : `SUBJID "${subjid || 'blank'}" must match PT-XXXX (potential PII or malformed ID).`;
        break;
      }
      case 'EC-VS-01': {
        const sys = Number(values.SYSBP);
        const dia = Number(values.DIABP);
        passed = !Number.isNaN(sys) && !Number.isNaN(dia) && sys > dia;
        detail = passed
          ? `SYSBP (${sys}) > DIABP (${dia}) mmHg.`
          : `BP inversion detected: SYSBP (${values.SYSBP}) must be strictly greater than DIABP (${values.DIABP}).`;
        break;
      }
      case 'EC-VS-02': {
        const temp = Number(values.TEMP_C);
        passed = !Number.isNaN(temp) && temp >= 35.0 && temp <= 39.5;
        detail = passed
          ? `TEMP_C=${temp} C within expected non-critical interval.`
          : `TEMP_C=${values.TEMP_C} C outside 35.0–39.5 C — clinical fever/hypothermia query triggered.`;
        break;
      }
      case 'EC-AE-01': {
        const start = values.AESTDTC ?? '';
        const end = values.AEENDTC ?? '';
        passed = !end || (Boolean(start) && end >= start);
        detail = passed
          ? end
            ? `AEENDTC (${end}) >= AESTDTC (${start}).`
            : 'AE ongoing (AEENDTC blank) — valid.'
          : `Date inversion: AEENDTC (${end}) precedes AESTDTC (${start}).`;
        break;
      }
      case 'EC-AE-02': {
        const ser = values.AESER ?? 'N';
        const sev = values.AESEV ?? 'Mild';
        passed = !(ser === 'Y' && sev === 'Mild');
        detail = passed
          ? `AESER=${ser} and AESEV=${sev} are clinically concordant.`
          : 'Discordant SAE grading: Serious (Y) paired with Mild severity requires Medical Monitor query.';
        break;
      }
      case 'EC-EX-01': {
        const start = values.EXSTDTC ?? '';
        const end = values.EXENDTC ?? '';
        passed = Boolean(start) && Boolean(end) && end >= start;
        detail = passed
          ? `EXENDTC (${end}) >= EXSTDTC (${start}).`
          : `Exposure end date (${end || 'blank'}) precedes exposure start date (${start || 'blank'}).`;
        break;
      }
      case 'EC-EX-02': {
        const adh = Number(values.ADHERENCE_PCT);
        passed = !Number.isNaN(adh) && adh >= 80 && adh <= 120;
        detail = passed
          ? `Pill-count adherence (${adh}%) meets protocol target (80%–120%).`
          : `Adherence (${values.ADHERENCE_PCT}%) outside 80%–120% compliance window.`;
        break;
      }
      case 'EC-LB-01': {
        const val = Number(values.LBORRES);
        passed = !Number.isNaN(val) && val > 0 && val <= 10000;
        detail = passed
          ? `LBORRES=${val} is positive and physiologically plausible.`
          : `LBORRES=${values.LBORRES} fails positive plausibility check (0 < LBORRES <= 10000).`;
        break;
      }
      case 'EC-LB-02': {
        const code = values.LBTESTCD ?? 'ALT';
        const unit = (values.LBORRESU ?? '').trim();
        const canonical = CANONICAL_LAB_UNITS[code] ?? '';
        passed = Boolean(canonical) && unit === canonical;
        detail = passed
          ? `Unit "${unit}" matches canonical CDISC unit for ${code}.`
          : `Unit mismatch for ${code}: received "${unit || 'blank'}", expected canonical "${canonical}".`;
        break;
      }
      default:
        break;
    }

    results.push({
      checkId: check.checkId,
      severity: check.severity,
      targetField: check.targetField,
      description: check.description,
      expressionSummary: check.expressionSummary,
      passed,
      detail,
    });
  }

  return results;
}

/**
 * Renders the CDASH-aligned eCRF Specification table and interactive Live Edit-Check Form Tester.
 *
 * @param props - Active study template and file download handler.
 * @returns eCRF Specification & Live Tester panel.
 */
export function EcrfSpecArtifactTab({
  template,
  onDownloadFile,
}: EcrfSpecArtifactTabProps) {
  const [activeDomain, setActiveDomain] = useState<EdcDomainCode>('VS');
  const [formValuesByDomain, setFormValuesByDomain] = useState<
    Record<EdcDomainCode, Record<string, string>>
  >(() => ({
    DM: { ...CLEAN_PRESETS.DM, ARMCD: template.arms[0]?.code ?? 'ACTIVE' },
    VS: { ...FAILING_PRESETS.VS },
    AE: { ...CLEAN_PRESETS.AE },
    EX: { ...CLEAN_PRESETS.EX },
    LB: { ...CLEAN_PRESETS.LB },
  }));

  const domainFields = useMemo(
    () => CDASH_ECRF_FIELDS.filter((f) => f.domain === activeDomain),
    [activeDomain],
  );

  const currentValues = formValuesByDomain[activeDomain];

  const evaluatedChecks = useMemo(
    () => evaluateDomainEditChecks(activeDomain, currentValues),
    [activeDomain, currentValues],
  );

  const missingRequiredFields = useMemo(
    () =>
      domainFields.filter(
        (f) => f.required && !(currentValues[f.cdashVariable] ?? '').trim(),
      ),
    [domainFields, currentValues],
  );

  const hardStopCount =
    evaluatedChecks.filter((c) => !c.passed && c.severity === 'Hard Stop')
      .length + missingRequiredFields.length;
  const softQueryCount = evaluatedChecks.filter(
    (c) => !c.passed && c.severity === 'Soft Query',
  ).length;

  /**
   * Switches the inspected CDASH eCRF domain.
   *
   * @param domain - Target domain code.
   */
  const handleSelectDomain = (domain: EdcDomainCode) => {
    logFunctionCall('EcrfSpecArtifactTab.handleSelectDomain', { domain });
    setActiveDomain(domain);
  };

  /**
   * Updates a live test form input value for the active domain.
   *
   * @param variable - CDASH variable name.
   * @param value - New string input value.
   */
  const handleFieldChange = (variable: string, value: string) => {
    setFormValuesByDomain((prev) => ({
      ...prev,
      [activeDomain]: {
        ...prev[activeDomain],
        [variable]: value,
      },
    }));
  };

  /**
   * Loads either a clean passing sample or a failing edit-check sample into the live tester.
   *
   * @param mode - `'clean'` or `'failing'`.
   */
  const handleLoadPreset = (mode: 'clean' | 'failing') => {
    logFunctionCall('EcrfSpecArtifactTab.handleLoadPreset', {
      domain: activeDomain,
      mode,
    });
    const source =
      mode === 'clean' ? CLEAN_PRESETS[activeDomain] : FAILING_PRESETS[activeDomain];
    setFormValuesByDomain((prev) => ({
      ...prev,
      [activeDomain]: {
        ...source,
        ...(activeDomain === 'DM' ? { ARMCD: template.arms[0]?.code ?? source.ARMCD } : {}),
      },
    }));
  };

  /**
   * Exports the full CDASH eCRF Specification as structured JSON.
   */
  const handleExportEcrfJson = () => {
    logFunctionCall('EcrfSpecArtifactTab.handleExportEcrfJson', {
      protocolId: template.protocolId,
    });
    const json = JSON.stringify(
      {
        protocol_id: template.protocolId,
        standard: 'CDISC CDASH v2.2 Aligned',
        fields: CDASH_ECRF_FIELDS,
        edit_checks: CDASH_EDIT_CHECKS,
      },
      null,
      2,
    );
    onDownloadFile(
      `${template.protocolId.toLowerCase()}_ecrf_specification.json`,
      json,
      'application/json;charset=utf-8',
    );
  };

  return (
    <div className="space-y-6">
      {/* Domain Selector Strip */}
      <div className="bg-white border border-slate-200 rounded-lg p-4 flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          {(['DM', 'VS', 'AE', 'EX', 'LB'] as EdcDomainCode[]).map((domain) => {
            const active = activeDomain === domain;
            const fieldCount = CDASH_ECRF_FIELDS.filter(
              (f) => f.domain === domain,
            ).length;
            return (
              <button
                key={domain}
                type="button"
                onClick={() => handleSelectDomain(domain)}
                className={`px-3.5 py-2 text-xs font-medium rounded-md border transition-colors cursor-pointer ${
                  active
                    ? 'bg-[#0F172A] text-white border-[#0F172A]'
                    : 'bg-white text-slate-700 border-slate-200 hover:bg-slate-50'
                }`}
              >
                <span className="font-mono font-semibold">{domain}</span>
                <span
                  className={`ml-1.5 font-mono text-[11px] ${
                    active ? 'text-teal-200' : 'text-slate-400'
                  }`}
                >
                  ({fieldCount})
                </span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={handleExportEcrfJson}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
        >
          <Download className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
          <span>Download eCRF Spec (.json)</span>
        </button>
      </div>

      {/* Main Split: Live Edit-Check Form Tester + Variable Spec Table */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Live Edit-Check Form Tester */}
        <section className="xl:col-span-5 bg-white border border-slate-200 rounded-lg p-6 space-y-5">
          <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-3 pb-4 border-b border-slate-100">
            <div>
              <h2 className="text-sm font-semibold text-[#0F172A]">
                Live Edit-Check Form Tester — {DOMAIN_META[activeDomain].title}
              </h2>
              <p className="text-xs text-slate-500 mt-0.5">
                Modify any CDASH field below to trigger real-time Hard Stop and Soft Query checks.
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => handleLoadPreset('failing')}
              className="px-3 py-1.5 text-xs font-medium text-[#DC2626] bg-red-50 hover:bg-red-100 border border-red-200 rounded-md transition-colors cursor-pointer"
            >
              Load Failing Sample
            </button>
            <button
              type="button"
              onClick={() => handleLoadPreset('clean')}
              className="px-3 py-1.5 text-xs font-medium text-[#0D9488] bg-teal-50 hover:bg-teal-100 border border-teal-200 rounded-md transition-colors cursor-pointer"
            >
              Load Clean Sample
            </button>
            <div className="ml-auto text-xs font-mono tabular-nums">
              {hardStopCount > 0 ? (
                <span className="text-[#DC2626] font-semibold">
                  {hardStopCount} Hard Stop{hardStopCount > 1 ? 's' : ''}
                </span>
              ) : softQueryCount > 0 ? (
                <span className="text-[#D97706] font-semibold">
                  {softQueryCount} Soft Quer{softQueryCount > 1 ? 'ies' : 'y'}
                </span>
              ) : (
                <span className="text-[#0D9488] font-semibold">
                  Form Ready to Save
                </span>
              )}
            </div>
          </div>

          <div className="space-y-3.5">
            {domainFields.map((field) => {
              const val = currentValues[field.cdashVariable] ?? '';
              return (
                <div key={field.fieldId} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <label
                      htmlFor={`ecrf-input-${field.fieldId}`}
                      className="font-medium text-[#0F172A]"
                    >
                      {field.label}{' '}
                      <span className="font-mono text-[11px] text-[#0D9488]">
                        ({field.cdashVariable})
                      </span>
                      {field.required && (
                        <span className="text-[#DC2626] ml-0.5">*</span>
                      )}
                    </label>
                    {field.unit && (
                      <span className="font-mono text-[11px] text-slate-400">
                        {field.unit}
                      </span>
                    )}
                  </div>

                  {field.dataType === 'select' && field.codelist ? (
                    <select
                      id={`ecrf-input-${field.fieldId}`}
                      value={val}
                      onChange={(e) =>
                        handleFieldChange(field.cdashVariable, e.target.value)
                      }
                      className="w-full px-3 py-2 text-xs font-mono text-[#0F172A] bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                    >
                      {field.codelist.map((opt) => (
                        <option key={opt} value={opt}>
                          {opt}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <input
                      id={`ecrf-input-${field.fieldId}`}
                      type={
                        field.dataType === 'date'
                          ? 'date'
                          : field.dataType === 'number'
                            ? 'number'
                            : 'text'
                      }
                      step={field.dataType === 'number' ? 'any' : undefined}
                      value={val}
                      onChange={(e) =>
                        handleFieldChange(field.cdashVariable, e.target.value)
                      }
                      className="w-full px-3 py-2 text-xs font-mono text-[#0F172A] bg-white border border-slate-300 rounded-md focus:outline-none focus:border-[#0D9488]"
                    />
                  )}
                  <div className="text-[11px] text-slate-500">
                    {field.helpText}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Live Evaluation Console */}
          <div className="pt-4 border-t border-slate-200 space-y-2.5">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Live Edit-Check Evaluation Results
            </div>

            {missingRequiredFields.map((field) => (
              <div
                key={`req-${field.fieldId}`}
                className="p-3 rounded-md border border-red-200 bg-red-50/70 text-xs flex items-start gap-2.5"
              >
                <ShieldX
                  className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5"
                  aria-hidden="true"
                />
                <div>
                  <div className="font-semibold text-[#DC2626]">
                    REQUIRED · {field.cdashVariable} — Hard Stop
                  </div>
                  <div className="text-slate-700 mt-0.5">
                    {field.label} is required by protocol eCRF specification.
                  </div>
                </div>
              </div>
            ))}

            {evaluatedChecks.map((res) => (
              <div
                key={res.checkId}
                className={`p-3 rounded-md border text-xs flex items-start gap-2.5 ${
                  res.passed
                    ? 'border-slate-200 bg-slate-50/50'
                    : res.severity === 'Hard Stop'
                      ? 'border-red-200 bg-red-50/70'
                      : 'border-amber-200 bg-amber-50/70'
                }`}
              >
                {res.passed ? (
                  <CheckCircle2
                    className="w-4 h-4 text-[#0D9488] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : res.severity === 'Hard Stop' ? (
                  <ShieldX
                    className="w-4 h-4 text-[#DC2626] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                ) : (
                  <AlertTriangle
                    className="w-4 h-4 text-[#D97706] shrink-0 mt-0.5"
                    aria-hidden="true"
                  />
                )}
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-[#0F172A]">
                      {res.checkId}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span
                      className={`font-semibold ${
                        res.passed
                          ? 'text-[#0D9488]'
                          : res.severity === 'Hard Stop'
                            ? 'text-[#DC2626]'
                            : 'text-[#D97706]'
                      }`}
                    >
                      {res.passed ? 'Pass' : res.severity}
                    </span>
                    <span className="text-slate-300" aria-hidden="true">
                      ·
                    </span>
                    <span className="font-mono text-[11px] text-slate-500">
                      {res.targetField}
                    </span>
                  </div>
                  <div className="text-slate-700 mt-1">{res.detail}</div>
                  <div className="font-mono text-[11px] text-slate-400 mt-1">
                    Rule: {res.expressionSummary}
                  </div>
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* CDASH Field Specification Table & Formal Edit Check Register */}
        <section className="xl:col-span-7 space-y-6">
          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200">
              <h3 className="text-sm font-semibold text-[#0F172A]">
                CDASH Variable Specification — {DOMAIN_META[activeDomain].title}
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                {DOMAIN_META[activeDomain].subtitle}
              </p>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-3 px-4 font-semibold">CDASH Var</th>
                    <th className="py-3 px-3 font-semibold">Label</th>
                    <th className="py-3 px-3 font-semibold">Type</th>
                    <th className="py-3 px-3 font-semibold">Req</th>
                    <th className="py-3 px-3 font-semibold">Codelist / Bounds</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {domainFields.map((f) => (
                    <tr key={f.fieldId} className="hover:bg-slate-50/70">
                      <td className="py-3 px-4 font-mono font-semibold text-[#0D9488] whitespace-nowrap">
                        {f.cdashVariable}
                      </td>
                      <td className="py-3 px-3">
                        <div className="font-medium text-[#0F172A]">
                          {f.label}
                        </div>
                        <div className="text-[11px] text-slate-500 mt-0.5">
                          {f.helpText}
                        </div>
                      </td>
                      <td className="py-3 px-3 font-mono text-slate-600">
                        {f.dataType}
                        {f.unit ? ` (${f.unit})` : ''}
                      </td>
                      <td className="py-3 px-3 font-mono font-semibold">
                        {f.required ? (
                          <span className="text-[#DC2626]">Y</span>
                        ) : (
                          <span className="text-slate-400">N</span>
                        )}
                      </td>
                      <td className="py-3 px-3 font-mono text-[11px] text-slate-600">
                        {f.codelist
                          ? f.codelist.join(' | ')
                          : f.min !== undefined
                            ? `${f.min} .. ${f.max}`
                            : 'Free / ISO Date'}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          <div className="bg-white border border-slate-200 rounded-lg overflow-hidden">
            <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-semibold text-[#0F172A]">
                  Complete Study Edit-Check Matrix
                </h3>
                <p className="text-xs text-slate-500 mt-0.5">
                  All {CDASH_EDIT_CHECKS.length} programmed eCRF edit checks across DM, VS, AE, EX, and LB.
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse text-xs">
                <thead>
                  <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                    <th className="py-2.5 px-4 font-semibold">Check ID</th>
                    <th className="py-2.5 px-3 font-semibold">Domain</th>
                    <th className="py-2.5 px-3 font-semibold">Severity</th>
                    <th className="py-2.5 px-3 font-semibold">Logic & Rule</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {CDASH_EDIT_CHECKS.map((chk) => (
                    <tr
                      key={chk.checkId}
                      onClick={() => handleSelectDomain(chk.domain)}
                      className={`cursor-pointer transition-colors ${
                        chk.domain === activeDomain
                          ? 'bg-teal-50/40'
                          : 'hover:bg-slate-50/70'
                      }`}
                    >
                      <td className="py-2.5 px-4 font-mono font-semibold text-[#0F172A] whitespace-nowrap">
                        {chk.checkId}
                      </td>
                      <td className="py-2.5 px-3 font-mono text-[#0D9488] font-semibold">
                        {chk.domain}
                      </td>
                      <td
                        className={`py-2.5 px-3 font-semibold whitespace-nowrap ${
                          chk.severity === 'Hard Stop'
                            ? 'text-[#DC2626]'
                            : 'text-[#D97706]'
                        }`}
                      >
                        {chk.severity}
                      </td>
                      <td className="py-2.5 px-3">
                        <div className="text-slate-700">{chk.description}</div>
                        <div className="font-mono text-[11px] text-slate-400 mt-0.5">
                          {chk.expressionSummary}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>
      </div>
    </div>
  );
}

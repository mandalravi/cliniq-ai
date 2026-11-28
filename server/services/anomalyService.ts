/**
 * Statistical Outlier, Longitudinal Trend & Cross-Signal Anomaly Detector (`anomaly.py` Equivalent).
 *
 * Feature Overview:
 * Implements all 3 statistical and cross-signal detectors from Sprint 2.2 of the
 * ClinIQ AI Implementation Plan:
 *   1. `ANOM_CROSS_SIGNAL_HEPATIC` (High): Combines a rising ALT/AST longitudinal trend
 *      with a drug-related hepatic adverse event on the same subject (`PT-1048`).
 *   2. `ANOM_ROBUST_OUTLIER` (High): Computes per-test Modified Z-Score
 *      (`0.6745 * (x - median) / MAD`) and IQR fences over unit-standardized, plausible
 *      measurements (`PT-1029` potassium = `8.4 mmol/L`).
 *   3. `ANOM_CONSECUTIVE_TREND` (Medium): Detects >= 3 consecutive strictly rising
 *      measurements for a laboratory analyte (`PT-1052` AST `44 -> 68 -> 96 U/L`).
 *
 * Use Cases:
 * 1. Statistical Quality Triage: Surfacing extreme biochemical outliers and rising
 *    longitudinal trajectories missed by static threshold rules.
 * 2. Cross-Table Safety Correlation: Linking laboratory enzyme elevation with
 *    drug-related hepatic adverse events on the same trial subject.
 */

import { SERVER_CONFIG } from '../config/serverConfig';
import {
  AdverseEventRecord,
  ClinicalSeverity,
  FindingRecord,
  LabRecord,
} from '../types/clinicalTypes';
import { logServerCall } from '../utils/serverLogger';

/**
 * Computes the median of a sorted numeric array.
 *
 * @param sorted - Ascending-sorted numeric array.
 * @returns Median value.
 */
function medianOfSorted(sorted: number[]): number {
  const n = sorted.length;
  if (n === 0) return 0;
  const mid = Math.floor(n / 2);
  return n % 2 === 0 ? (sorted[mid - 1] + sorted[mid]) / 2 : sorted[mid];
}

/**
 * Computes the p-th quantile (linear interpolation) of a sorted numeric array.
 *
 * @param sorted - Ascending-sorted numeric array.
 * @param p - Quantile in `[0, 1]` (e.g. `0.25` for Q1, `0.75` for Q3).
 * @returns Interpolated quantile value.
 */
function quantileOfSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = (sorted.length - 1) * p;
  const lo = Math.floor(idx);
  const hi = Math.ceil(idx);
  if (lo === hi) return sorted[lo];
  return sorted[lo] + (sorted[hi] - sorted[lo]) * (idx - lo);
}

/**
 * Checks whether an adverse event term represents a hepatic/liver safety signal.
 *
 * @param term - Adverse event description text.
 * @returns True when hepatic/liver/transaminase terminology is matched.
 */
function isHepaticAdverseEvent(term: string): boolean {
  return /(hepat|liver|transaminase|alt|ast|jaundice|bilirubin)/i.test(term);
}

/**
 * Finds the trailing strictly rising consecutive sequence of length >= `minPoints`.
 *
 * @param points - Lab records for one `(subject_id, test_name)` sorted by `visit_week`.
 * @param minPoints - Minimum required consecutive strictly increasing points.
 * @returns Array of rising `LabRecord` points or `null` if no qualifying trend exists.
 */
function findConsecutiveRisingRun(
  points: LabRecord[],
  minPoints: number,
): LabRecord[] | null {
  let run: LabRecord[] = [];
  for (const pt of points) {
    if (pt.value === null) {
      run = [];
      continue;
    }
    if (run.length === 0) {
      run = [pt];
    } else {
      const prev = run[run.length - 1];
      if (prev.value !== null && pt.value > prev.value && pt.visit_week > prev.visit_week) {
        run.push(pt);
      } else {
        run = [pt];
      }
    }
  }
  return run.length >= minPoints ? run : null;
}

/**
 * Runs statistical outlier, consecutive trend, and cross-signal hepatic anomaly detection.
 *
 * @param runId - Parent analysis run identifier.
 * @param labs - Parsed laboratory measurement records.
 * @param adverseEvents - Parsed adverse event records.
 * @returns Array of statistical and cross-signal `FindingRecord` instances.
 */
export function runAnomalyDetectors(
  runId: string,
  labs: LabRecord[],
  adverseEvents: AdverseEventRecord[],
): FindingRecord[] {
  logServerCall('anomalyService.runAnomalyDetectors', {
    runId,
    labCount: labs.length,
    aeCount: adverseEvents.length,
  });

  const findings: FindingRecord[] = [];
  let seq = 1;
  const nextId = () => `${runId}-A${String(seq++).padStart(3, '0')}`;

  // Filter to valid, unit-standardized, biologically plausible records so deterministic
  // rule failures (negative Hgb, unit mismatches) are not double-counted as statistical outliers.
  const cleanLabs = labs.filter((lab) => {
    if (lab.value === null || Number.isNaN(lab.value)) return false;
    const expectedUnit = SERVER_CONFIG.clinicalProtocol.standardUnits[lab.test_name];
    if (expectedUnit && lab.unit !== expectedUnit) return false;
    const bounds = SERVER_CONFIG.clinicalProtocol.plausibleBounds[lab.test_name];
    if (bounds && (lab.value < bounds.min || lab.value > bounds.max)) return false;
    return true;
  });

  // Group by subject + test_name for longitudinal trend checks
  const bySubjectTest = new Map<string, LabRecord[]>();
  for (const lab of cleanLabs) {
    const key = `${lab.subject_id}|${lab.test_name}`;
    const list = bySubjectTest.get(key) ?? [];
    list.push(lab);
    bySubjectTest.set(key, list);
  }
  for (const list of bySubjectTest.values()) {
    list.sort((a, b) => a.visit_week - b.visit_week);
  }

  // Track subjects/analytes elevated to ANOM_CROSS_SIGNAL_HEPATIC so we avoid duplicate alerts
  const hepaticCrossSignalKeys = new Set<string>();

  // 1. ANOM_CROSS_SIGNAL_HEPATIC (High)
  const drugRelatedHepaticAes = adverseEvents.filter(
    (ae) => ae.related === 'Y' && isHepaticAdverseEvent(ae.ae_term),
  );

  for (const ae of drugRelatedHepaticAes) {
    const altPoints = bySubjectTest.get(`${ae.subject_id}|alt`) ?? [];
    const astPoints = bySubjectTest.get(`${ae.subject_id}|ast`) ?? [];
    const altRun = findConsecutiveRisingRun(
      altPoints,
      SERVER_CONFIG.clinicalProtocol.minConsecutiveRisingPoints,
    );
    const astRun = findConsecutiveRisingRun(
      astPoints,
      SERVER_CONFIG.clinicalProtocol.minConsecutiveRisingPoints,
    );

    const primaryRun =
      altRun && (altRun[altRun.length - 1].value ?? 0) >= SERVER_CONFIG.clinicalProtocol.hepaticTrendThresholdU_L
        ? altRun
        : astRun && (astRun[astRun.length - 1].value ?? 0) >= SERVER_CONFIG.clinicalProtocol.hepaticTrendThresholdU_L
          ? astRun
          : null;

    if (primaryRun) {
      hepaticCrossSignalKeys.add(`${ae.subject_id}|alt`);
      hepaticCrossSignalKeys.add(`${ae.subject_id}|ast`);
      const lastThree = primaryRun.slice(-3);
      const trajectoryStr = lastThree.map((p) => `${p.value}`).join(' -> ');

      findings.push({
        finding_id: nextId(),
        run_id: runId,
        subject_id: ae.subject_id,
        category: 'Cross-Signal Safety',
        rule_id: 'ANOM_CROSS_SIGNAL_HEPATIC',
        severity: ClinicalSeverity.High,
        detection_method: 'cross_signal',
        score: 0.99,
        status: 'open',
        evidence_summary: `Rising ${lastThree[0].test_name.toUpperCase()} trend (${trajectoryStr} ${lastThree[0].unit}) co-occurring with drug-related hepatic AE (${ae.ae_term})`,
        evidence: [
          ...lastThree.map((pt) => ({
            field: `${pt.test_name}_week_${pt.visit_week}`,
            value: pt.value,
            expected: `Stable transaminase <= 45 ${pt.unit}`,
            source_row: pt.source_row,
          })),
          {
            field: 'ae_term',
            value: ae.ae_term,
            expected: 'No concurrent drug-related hepatic AE with rising ALT/AST',
            source_row: ae.source_row,
          },
          {
            field: 'related',
            value: ae.related,
            expected: 'Escalated safety reconciliation required when related=Y',
            source_row: ae.source_row,
          },
        ],
      });
    }
  }

  // 2. ANOM_CONSECUTIVE_TREND (Medium)
  for (const [key, points] of bySubjectTest.entries()) {
    if (hepaticCrossSignalKeys.has(key)) continue;
    const rising = findConsecutiveRisingRun(
      points,
      SERVER_CONFIG.clinicalProtocol.minConsecutiveRisingPoints,
    );
    if (!rising) continue;
    const lastThree = rising.slice(-3);
    const firstVal = lastThree[0].value ?? 0;
    const lastVal = lastThree[lastThree.length - 1].value ?? 0;
    // Require clinically meaningful elevation (>= 50% increase across >= 3 rising points)
    if (firstVal <= 0 || lastVal / firstVal < 1.5) continue;

    const trajectoryStr = lastThree.map((p) => `${p.value}`).join(' -> ');
    findings.push({
      finding_id: nextId(),
      run_id: runId,
      subject_id: lastThree[0].subject_id,
      category: 'Longitudinal Trend',
      rule_id: 'ANOM_CONSECUTIVE_TREND',
      severity: ClinicalSeverity.Medium,
      detection_method: 'statistical_anomaly',
      score: 0.78,
      status: 'open',
      evidence_summary: `${lastThree[0].test_name.toUpperCase()} rose across ${lastThree.length} consecutive visits (${trajectoryStr} ${lastThree[0].unit})`,
      evidence: lastThree.map((pt) => ({
        field: `${pt.test_name}_week_${pt.visit_week}`,
        value: pt.value,
        expected: `Non-escalating longitudinal ${pt.test_name} (${pt.unit})`,
        source_row: pt.source_row,
      })),
    });
  }

  // 3. ANOM_ROBUST_OUTLIER (High): Per-test Modified Z-Score & IQR fence
  const byTest = new Map<string, LabRecord[]>();
  for (const lab of cleanLabs) {
    if (hepaticCrossSignalKeys.has(`${lab.subject_id}|${lab.test_name}`)) continue;
    const list = byTest.get(lab.test_name) ?? [];
    list.push(lab);
    byTest.set(lab.test_name, list);
  }

  for (const [testName, records] of byTest.entries()) {
    const values = records
      .map((r) => r.value as number)
      .sort((a, b) => a - b);
    if (values.length < 10) continue;

    const med = medianOfSorted(values);
    const absDevs = values.map((v) => Math.abs(v - med)).sort((a, b) => a - b);
    const mad = medianOfSorted(absDevs) || 0.0001;
    const q1 = quantileOfSorted(values, 0.25);
    const q3 = quantileOfSorted(values, 0.75);
    const iqr = q3 - q1;
    const lowFence = q1 - SERVER_CONFIG.clinicalProtocol.iqrMultiplier * iqr;
    const highFence = q3 + SERVER_CONFIG.clinicalProtocol.iqrMultiplier * iqr;

    for (const rec of records) {
      // Skip records already flagged as consecutive trend
      const alreadyTrend = findings.some(
        (f) =>
          f.rule_id === 'ANOM_CONSECUTIVE_TREND' &&
          f.subject_id === rec.subject_id &&
          f.evidence.some((ev) => ev.source_row === rec.source_row),
      );
      if (alreadyTrend) continue;

      const x = rec.value as number;
      const modZ = Number(((0.6745 * (x - med)) / mad).toFixed(2));
      const outsideIqr = x < lowFence || x > highFence;

      if (Math.abs(modZ) >= SERVER_CONFIG.clinicalProtocol.modifiedZThreshold && outsideIqr) {
        findings.push({
          finding_id: nextId(),
          run_id: runId,
          subject_id: rec.subject_id,
          category: 'Statistical Outlier',
          rule_id: 'ANOM_ROBUST_OUTLIER',
          severity: ClinicalSeverity.High,
          detection_method: 'statistical_anomaly',
          score: Number(Math.min(0.99, Math.abs(modZ) / 20).toFixed(2)),
          status: 'open',
          evidence_summary: `${testName} = ${x} ${rec.unit} at Week ${rec.visit_week} (Modified Z-Score = ${modZ}, median = ${med.toFixed(2)})`,
          evidence: [
            {
              field: testName,
              value: x,
              expected: `Cohort IQR fence ${lowFence.toFixed(2)} to ${highFence.toFixed(2)} ${rec.unit} (median ${med.toFixed(2)})`,
              source_row: rec.source_row,
            },
            {
              field: 'modified_z_score',
              value: modZ,
              expected: `|Z| < ${SERVER_CONFIG.clinicalProtocol.modifiedZThreshold}`,
              source_row: rec.source_row,
            },
            {
              field: 'visit_week',
              value: rec.visit_week,
              expected: 'Within cohort distribution',
              source_row: rec.source_row,
            },
          ],
        });
      }
    }
  }

  return findings;
}

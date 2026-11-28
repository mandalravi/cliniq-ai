/**
 * Longitudinal Laboratory Trajectory SVG Chart for Finding Detail Drawer.
 *
 * Feature Overview:
 * Renders a crisp, calibrated scientific SVG trajectory chart of a subject's
 * scheduled laboratory measurements across Weeks 0, 2, 4, 8, and 12. Highlights
 * flagged anomalies such as `PT-1048` rising ALT (`25 -> 32 -> 78 -> 164 -> 295 U/L`),
 * `PT-1052` rising AST (`44 -> 68 -> 96 U/L`), `PT-1029` potassium spike (`8.4 mmol/L`),
 * and `PT-1004` implausible negative hemoglobin (`-13.8 g/dL`), with clean monospace
 * coordinate labels and optional adverse-event co-occurrence note.
 *
 * Use Cases:
 * 1. Cross-Signal Verification: Letting clinical QA reviewers visually confirm rising
 *    transaminase trajectories alongside a drug-related hepatic AE (`PT-1048`).
 * 2. Outlier Context: Showing how a single visit spikes above prior baseline visits.
 */

import type {
  AdverseEventRecord,
  LabRecord,
} from '../../server/types/clinicalTypes';

interface SubjectLabChartProps {
  subjectId: string;
  testName: string;
  labs: LabRecord[];
  adverseEvents: AdverseEventRecord[];
}

/**
 * Renders a clean calibrated SVG longitudinal lab chart for a single analyte.
 *
 * @param props - Subject ID, analyte test name, subject's lab records, and AEs.
 * @returns Calibrated SVG chart card or null if fewer than 2 numeric points exist.
 */
export function SubjectLabChart({
  subjectId,
  testName,
  labs,
  adverseEvents,
}: SubjectLabChartProps) {
  const series = labs
    .filter((l) => l.test_name.toLowerCase() === testName.toLowerCase() && l.value !== null)
    .sort((a, b) => a.visit_week - b.visit_week);

  if (series.length < 2) {
    return null;
  }

  const unit = series[0].unit;
  const values = series.map((p) => p.value as number);
  const minVal = Math.min(...values);
  const maxVal = Math.max(...values);
  const span = maxVal - minVal || 1;
  const yMin = minVal - span * 0.15;
  const yMax = maxVal + span * 0.18;

  const width = 520;
  const height = 165;
  const padLeft = 48;
  const padRight = 24;
  const padTop = 18;
  const padBottom = 32;
  const plotW = width - padLeft - padRight;
  const plotH = height - padTop - padBottom;

  const xScale = (idx: number) =>
    padLeft + (series.length === 1 ? plotW / 2 : (idx / (series.length - 1)) * plotW);
  const yScale = (v: number) =>
    padTop + plotH - ((v - yMin) / (yMax - yMin || 1)) * plotH;

  const polylinePoints = series
    .map((pt, idx) => `${xScale(idx).toFixed(1)},${yScale(pt.value as number).toFixed(1)}`)
    .join(' ');

  const yTicks = [yMin, (yMin + yMax) / 2, yMax];

  return (
    <div className="border border-slate-200 rounded-md p-4 bg-slate-50/50 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-xs font-semibold text-[#0F172A]">
          Longitudinal {testName.toUpperCase()} Trajectory ({subjectId})
        </div>
        <div className="text-xs font-mono tabular-nums text-slate-500">
          Unit: {unit} · {series.length} visits
        </div>
      </div>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label={`${testName} longitudinal lab trajectory for ${subjectId}`}
        className="w-full h-auto block"
      >
        {yTicks.map((tick, idx) => {
          const y = yScale(tick);
          return (
            <g key={idx}>
              <line
                x1={padLeft}
                y1={y}
                x2={width - padRight}
                y2={y}
                stroke="#E2E8F0"
                strokeWidth="1"
              />
              <text
                x={padLeft - 8}
                y={y + 3.5}
                textAnchor="end"
                className="fill-slate-400 text-[10px] font-mono"
              >
                {tick.toFixed(Math.abs(tick) < 10 ? 1 : 0)}
              </text>
            </g>
          );
        })}

        <polyline
          fill="none"
          stroke="#0D9488"
          strokeWidth="2"
          points={polylinePoints}
        />

        {series.map((pt, idx) => {
          const cx = xScale(idx);
          const cy = yScale(pt.value as number);
          const isExtreme =
            (pt.value as number) === maxVal || (pt.value as number) < 0;
          return (
            <g key={`${pt.visit_week}-${pt.source_row}`}>
              <circle
                cx={cx}
                cy={cy}
                r={isExtreme ? 4.5 : 3.5}
                fill={isExtreme ? '#DC2626' : '#0F172A'}
                stroke="#FFFFFF"
                strokeWidth="1.5"
              />
              <text
                x={cx}
                y={cy - 9}
                textAnchor="middle"
                className={`text-[10px] font-mono font-medium ${
                  isExtreme ? 'fill-[#DC2626]' : 'fill-slate-700'
                }`}
              >
                {pt.value}
              </text>
              <text
                x={cx}
                y={height - 10}
                textAnchor="middle"
                className="fill-slate-500 text-[10px] font-mono"
              >
                Wk {pt.visit_week}
              </text>
            </g>
          );
        })}
      </svg>

      {adverseEvents.length > 0 && (
        <div className="pt-2 border-t border-slate-200 text-xs text-slate-600">
          <span className="font-semibold text-[#0F172A]">Concurrent AE record: </span>
          {adverseEvents
            .map(
              (ae) =>
                `${ae.ae_id} — ${ae.ae_term} (${ae.start_date} to ${ae.end_date}, serious=${ae.serious}, severity=${ae.severity}, related=${ae.related})`,
            )
            .join(' · ')}
        </div>
      )}
    </div>
  );
}

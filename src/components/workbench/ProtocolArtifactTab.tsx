/**
 * Clinical Trial Protocol Artifact Viewer for the ClinIQ AI Trial Data Workbench.
 *
 * Feature Overview:
 * Renders Artifact 1 of the Trial Data Workbench — a structured, protocol-grade view of
 * the active therapeutic study template (`CLQ-HEP-301`, `CLQ-ONC-204`, or `CLQ-CVM-309`):
 *   - **Protocol Synopsis & Arms**: Protocol ID, phase, therapeutic area, sponsor,
 *     investigational product, comparator, dosing regimen, study design summary, treatment
 *     arms with randomization ratios, and primary/secondary endpoints.
 *   - **Eligibility Criteria**: Two-column structured Inclusion and Exclusion criteria.
 *   - **Schedule of Assessments (SoA) Matrix**: Visit-by-visit tabular matrix from
 *     Screening through Day 1, Weeks 2/4/8/12, and Follow-Up mapped to CDASH domains.
 *   - **Safety Stopping & Dosing Hold Rules**: Actionable trigger thresholds, escalation
 *     windows, and required clinical interventions, plus the Protocol Reference Lab Panel.
 *
 * Use Cases:
 * 1. Protocol Alignment Review: Letting clinical data managers cross-check generated EDC
 *    domains and lab reconciliation reference limits directly against study specifications.
 * 2. One-Click Protocol Export: Allowing quick download of the complete Protocol `.md`
 *    document directly from the protocol view.
 */

import { Download, ShieldAlert } from 'lucide-react';
import { buildProtocolMarkdown } from '../../services/workbenchGenerator';
import type {
  StudyTemplateSpec,
  WorkbenchConfig,
} from '../../types/workbenchTypes';
import { logFunctionCall } from '../../utils/logger';

interface ProtocolArtifactTabProps {
  template: StudyTemplateSpec;
  config: WorkbenchConfig;
  onDownloadFile: (filename: string, content: string, mimeType: string) => void;
}

/**
 * Renders the full Clinical Trial Protocol artifact view (Synopsis, Eligibility, SoA, Stopping Rules).
 *
 * @param props - Active study template, generator configuration, and download callback.
 * @returns Structured clinical protocol panel.
 */
export function ProtocolArtifactTab({
  template,
  config,
  onDownloadFile,
}: ProtocolArtifactTabProps) {
  /**
   * Triggers a Markdown download of the currently viewed protocol specification.
   */
  const handleDownloadProtocolMd = () => {
    logFunctionCall('ProtocolArtifactTab.handleDownloadProtocolMd', {
      protocolId: template.protocolId,
      seed: config.seed,
    });
    const md = buildProtocolMarkdown(template, config);
    onDownloadFile(
      `${template.protocolId.toLowerCase()}_protocol.md`,
      md,
      'text/markdown;charset=utf-8',
    );
  };

  return (
    <div className="space-y-6">
      {/* Protocol Synopsis Card */}
      <section className="bg-white border border-slate-200 rounded-lg p-6">
        <div className="flex flex-col sm:flex-row sm:items-start sm:justify-between gap-4 pb-5 border-b border-slate-100">
          <div className="space-y-1.5 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs font-mono text-slate-500">
              <span className="font-semibold text-[#0D9488]">
                {template.protocolId}
              </span>
              <span aria-hidden="true">·</span>
              <span>{template.phase}</span>
              <span aria-hidden="true">·</span>
              <span>{template.therapeuticArea}</span>
            </div>
            <h2 className="text-lg font-bold tracking-tight text-[#0F172A] leading-snug">
              {template.fullTitle}
            </h2>
            <p className="text-xs text-slate-500">Sponsor: {template.sponsor}</p>
          </div>

          <button
            type="button"
            onClick={handleDownloadProtocolMd}
            className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium text-[#0F172A] bg-white border border-slate-200 hover:bg-slate-50 rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Download className="w-3.5 h-3.5 text-[#0D9488]" aria-hidden="true" />
            <span>Download Protocol (.md)</span>
          </button>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5 pt-5 text-xs">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Investigational Product
            </div>
            <div className="mt-1 font-medium text-[#0F172A]">
              {template.investigationalProduct}
            </div>
            <div className="text-slate-500 mt-0.5">{template.routeAndDose}</div>
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Comparator
            </div>
            <div className="mt-1 font-medium text-[#0F172A]">
              {template.comparator}
            </div>
            <div className="text-slate-500 mt-0.5">
              Sites: {template.sites.join(', ')}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Treatment Arms
            </div>
            <div className="mt-1 space-y-1">
              {template.arms.map((arm) => (
                <div key={arm.code} className="text-[#0F172A]">
                  <span className="font-mono text-[11px] text-[#0D9488]">
                    {arm.code}
                  </span>{' '}
                  — {arm.label} ({arm.allocationRatio}x)
                </div>
              ))}
            </div>
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Synthetic Cohort Parameters
            </div>
            <div className="mt-1 font-mono tabular-nums text-[#0F172A]">
              {config.subjectCount} Subjects · Seed {config.seed}
            </div>
            <div className="text-slate-500 mt-0.5">
              Target discrepancy rate: {config.discrepancyRatePct}%
            </div>
          </div>
        </div>

        <div className="mt-5 pt-5 border-t border-slate-100 grid grid-cols-1 lg:grid-cols-2 gap-6 text-xs">
          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Study Design Summary
            </div>
            <p className="text-slate-700 leading-relaxed">
              {template.studyDesignSummary}
            </p>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mt-4 mb-1.5">
              Primary Endpoint
            </div>
            <p className="text-[#0F172A] font-medium leading-relaxed">
              {template.primaryEndpoint}
            </p>
          </div>

          <div>
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-1.5">
              Secondary Endpoints
            </div>
            <ul className="space-y-2 text-slate-700 list-disc pl-4">
              {template.secondaryEndpoints.map((ep) => (
                <li key={ep} className="leading-relaxed">
                  {ep}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      {/* Eligibility Criteria */}
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Inclusion Criteria
            </h3>
            <span className="text-xs font-mono text-[#0D9488]">
              {template.inclusionCriteria.length} criteria
            </span>
          </div>
          <ol className="mt-4 space-y-3 text-xs text-slate-700">
            {template.inclusionCriteria.map((criterion, idx) => (
              <li key={criterion} className="flex gap-3 leading-relaxed">
                <span className="font-mono text-[11px] text-[#0D9488] font-semibold shrink-0 mt-0.5">
                  IC-{idx + 1}
                </span>
                <span>{criterion}</span>
              </li>
            ))}
          </ol>
        </div>

        <div className="bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center justify-between pb-3 border-b border-slate-100">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Exclusion Criteria
            </h3>
            <span className="text-xs font-mono text-[#DC2626]">
              {template.exclusionCriteria.length} criteria
            </span>
          </div>
          <ol className="mt-4 space-y-3 text-xs text-slate-700">
            {template.exclusionCriteria.map((criterion, idx) => (
              <li key={criterion} className="flex gap-3 leading-relaxed">
                <span className="font-mono text-[11px] text-[#DC2626] font-semibold shrink-0 mt-0.5">
                  EC-{idx + 1}
                </span>
                <span>{criterion}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {/* Schedule of Assessments Matrix */}
      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
          <div>
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Schedule of Assessments (SoA) Matrix
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Protocol-mandated visit cadence mapped to CDISC CDASH domains.
            </p>
          </div>
          <span className="text-xs font-mono text-slate-500">
            {template.scheduleOfAssessments.length} procedures · 7 visit windows
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                <th className="py-3 px-4 font-semibold">Assessment</th>
                <th className="py-3 px-3 font-semibold">Category</th>
                <th className="py-3 px-3 font-semibold">CDASH</th>
                <th className="py-3 px-3 font-semibold text-center">Screen</th>
                <th className="py-3 px-3 font-semibold text-center">Day 1</th>
                <th className="py-3 px-3 font-semibold text-center">Wk 2</th>
                <th className="py-3 px-3 font-semibold text-center">Wk 4</th>
                <th className="py-3 px-3 font-semibold text-center">Wk 8</th>
                <th className="py-3 px-3 font-semibold text-center">Wk 12</th>
                <th className="py-3 px-3 font-semibold text-center">Follow-Up</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {template.scheduleOfAssessments.map((row) => (
                <tr key={row.assessment} className="hover:bg-slate-50/70">
                  <td className="py-3 px-4 font-medium text-[#0F172A]">
                    {row.assessment}
                  </td>
                  <td className="py-3 px-3 text-slate-600">{row.category}</td>
                  <td className="py-3 px-3 font-mono font-semibold text-[#0D9488]">
                    {row.cdashDomain}
                  </td>
                  {[
                    row.screening,
                    row.day1,
                    row.week2,
                    row.week4,
                    row.week8,
                    row.week12,
                    row.followUp,
                  ].map((cell, idx) => (
                    <td
                      key={`${row.assessment}-${idx}`}
                      className={`py-3 px-3 text-center font-mono ${
                        cell === 'X'
                          ? 'text-[#0F172A] font-bold'
                          : 'text-slate-300'
                      }`}
                    >
                      {cell}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      {/* Safety Stopping Rules & Central Lab Reference Panel */}
      <section className="grid grid-cols-1 xl:grid-cols-5 gap-6">
        <div className="xl:col-span-3 bg-white border border-slate-200 rounded-lg p-6">
          <div className="flex items-center gap-2 pb-3 border-b border-slate-100">
            <ShieldAlert
              className="w-4 h-4 text-[#DC2626]"
              aria-hidden="true"
            />
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Safety Stopping & Dosing Hold Rules
            </h3>
          </div>
          <div className="mt-4 space-y-4">
            {template.stoppingRules.map((rule) => (
              <div
                key={rule.ruleId}
                className="p-4 border border-slate-200 rounded-md bg-slate-50/40 space-y-1.5 text-xs"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="font-semibold text-[#0F172A]">
                    <span className="font-mono text-[#DC2626] mr-2">
                      {rule.ruleId}
                    </span>
                    {rule.title}
                  </div>
                  <span className="font-mono text-[11px] font-semibold text-[#D97706]">
                    Escalation: {rule.escalationWindow}
                  </span>
                </div>
                <p className="text-slate-700 leading-relaxed">
                  <span className="font-medium text-[#0F172A]">Trigger:</span>{' '}
                  {rule.triggerCondition}
                </p>
                <p className="text-slate-600 leading-relaxed">
                  <span className="font-medium text-[#0F172A]">
                    Required Action:
                  </span>{' '}
                  {rule.requiredAction}
                </p>
              </div>
            ))}
          </div>
        </div>

        <div className="xl:col-span-2 bg-white border border-slate-200 rounded-lg overflow-hidden">
          <div className="px-5 py-4 border-b border-slate-200">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Protocol Lab Reference Panel
            </h3>
            <p className="text-xs text-slate-500 mt-0.5">
              Canonical units, LOINC codes, and critical thresholds used in EDC & Central Lab generation.
            </p>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-xs">
              <thead>
                <tr className="bg-slate-50 border-b border-slate-200 text-[11px] uppercase tracking-wider text-slate-500">
                  <th className="py-2.5 px-4 font-semibold">Test</th>
                  <th className="py-2.5 px-3 font-semibold">LOINC</th>
                  <th className="py-2.5 px-3 font-semibold">Unit</th>
                  <th className="py-2.5 px-3 font-semibold text-right">Ref Range</th>
                  <th className="py-2.5 px-4 font-semibold text-right">Crit High</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {template.labPanel.map((lab) => (
                  <tr key={lab.testCode} className="hover:bg-slate-50/60">
                    <td className="py-2.5 px-4">
                      <div className="font-mono font-semibold text-[#0F172A]">
                        {lab.testCode}
                      </div>
                      <div className="text-[11px] text-slate-500">
                        {lab.testName}
                      </div>
                    </td>
                    <td className="py-2.5 px-3 font-mono text-slate-600">
                      {lab.loincCode}
                    </td>
                    <td className="py-2.5 px-3 font-mono text-[#0D9488]">
                      {lab.unit}
                    </td>
                    <td className="py-2.5 px-3 font-mono tabular-nums text-right text-slate-700">
                      {lab.normalLow}–{lab.normalHigh}
                    </td>
                    <td className="py-2.5 px-4 font-mono tabular-nums text-right font-semibold text-[#DC2626]">
                      &gt;= {lab.criticalHigh}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </section>
    </div>
  );
}

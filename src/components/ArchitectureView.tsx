/**
 * Interactive System Architecture Pipeline & Gemini 4 Governance View.
 *
 * Feature Overview:
 * Visualizes the 6-stage ClinIQ AI architecture from CSV upload and HTTP 422 PII
 * blocking through GCS staging, BigQuery ingestion, deterministic/statistical detection,
 * `gemini-decision-1` fast triage gating, Gemini 4 grounded explanations, and human
 * review persistence. Clicking any stage reveals its runtime, guardrails, and direct
 * jump links into the Repository Structure explorer.
 *
 * Use Cases:
 * 1. Architectural Walkthrough: Tracing how raw clinical CSVs move across React, Cloud
 *    Run, GCS, BigQuery, and Gemini 4 APIs.
 * 2. Model Compliance Audit: Reviewing allowed Gemini 4 models, API versions (`v1` vs
 *    `v1beta`), and prohibited parameters from Section 2.3 of the implementation plan.
 */

import { ArrowRight, ArrowUpRight } from 'lucide-react';
import { useState } from 'react';
import { APP_CONFIG } from '../config/appConfig';
import { ARCHITECTURE_STAGES } from '../data/architectureData';
import { logFunctionCall } from '../utils/logger';

interface ArchitectureViewProps {
  onJumpToFile: (path: string) => void;
}

/**
 * Renders the interactive end-to-end architecture flow and Gemini 4 API governance reference.
 *
 * @param props - Callback to navigate directly to a referenced repository file.
 * @returns System architecture documentation screen.
 */
export function ArchitectureView({ onJumpToFile }: ArchitectureViewProps) {
  const [selectedStageId, setSelectedStageId] = useState<string>(
    ARCHITECTURE_STAGES[0].id,
  );

  const selectedStage =
    ARCHITECTURE_STAGES.find((s) => s.id === selectedStageId) ??
    ARCHITECTURE_STAGES[0];

  /**
   * Selects a pipeline stage to inspect its guardrails and implementing files.
   *
   * @param stageId - Unique architecture stage identifier.
   */
  const handleSelectStage = (stageId: string) => {
    logFunctionCall('ArchitectureView.handleSelectStage', { stageId });
    setSelectedStageId(stageId);
  };

  const modelRows = [
    APP_CONFIG.geminiModels.triageGating,
    APP_CONFIG.geminiModels.primaryExplanation,
    APP_CONFIG.geminiModels.secondaryExplanation,
    APP_CONFIG.geminiModels.auxiliaryModel,
  ];

  return (
    <div className="space-y-8">
      <section className="space-y-2">
        <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
          System Architecture & Data Flow
        </h1>
        <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
          ClinIQ AI transforms de-identified clinical trial CSV tables into explainable,
          severity-prioritised quality findings through deterministic rules, statistical
          anomaly detection, grounded Gemini 4 reasoning, and human-in-the-loop review.
          Select any stage below to inspect its guardrails and source files.
        </p>
      </section>

      <section
        aria-label="Six-stage data pipeline"
        className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4"
      >
        {ARCHITECTURE_STAGES.map((stage, index) => {
          const isSelected = stage.id === selectedStage.id;
          return (
            <button
              key={stage.id}
              type="button"
              onClick={() => handleSelectStage(stage.id)}
              aria-pressed={isSelected}
              className={`text-left p-5 rounded-lg border transition-colors duration-150 cursor-pointer focus-visible:outline-2 focus-visible:outline-[#0D9488] ${
                isSelected
                  ? 'bg-[#0F172A] text-white border-[#0F172A]'
                  : 'bg-white text-slate-900 border-slate-200 hover:border-slate-300 hover:bg-slate-50/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2 text-xs font-mono tabular-nums">
                <span className={isSelected ? 'text-teal-300' : 'text-[#0D9488]'}>
                  Stage {stage.stepNumber}
                </span>
                {index < ARCHITECTURE_STAGES.length - 1 && (
                  <ArrowRight
                    className={`w-3.5 h-3.5 ${
                      isSelected ? 'text-slate-400' : 'text-slate-300'
                    }`}
                    aria-hidden="true"
                  />
                )}
              </div>
              <div className="text-sm font-semibold mt-2">{stage.title}</div>
              <div
                className={`text-xs mt-1 font-mono truncate ${
                  isSelected ? 'text-slate-300' : 'text-slate-500'
                }`}
              >
                {stage.component}
              </div>
            </button>
          );
        })}
      </section>

      <section className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200">
        <div className="p-6 space-y-2">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span className="font-mono tabular-nums font-medium text-[#0D9488]">
              Stage {selectedStage.stepNumber}
            </span>
            <span aria-hidden="true">·</span>
            <span className="font-mono">{selectedStage.runtime}</span>
          </div>
          <h2 className="text-lg font-semibold text-[#0F172A]">
            {selectedStage.title}
          </h2>
          <p className="text-sm text-slate-600 leading-relaxed max-w-3xl">
            {selectedStage.description}
          </p>
        </div>

        <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Enforced Guardrails
            </h3>
            <ul className="space-y-2 text-sm text-slate-700">
              {selectedStage.guardrails.map((rule, idx) => (
                <li key={idx} className="flex items-start gap-2.5">
                  <span className="font-mono tabular-nums text-xs text-slate-400 mt-0.5">
                    {String(idx + 1).padStart(2, '0')}.
                  </span>
                  <span>{rule}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="space-y-2.5">
            <h3 className="text-sm font-semibold text-[#0F172A]">
              Implementing Repository Files
            </h3>
            <div className="divide-y divide-slate-100 border border-slate-200 rounded-md">
              {selectedStage.relatedPaths.map((filePath) => (
                <button
                  key={filePath}
                  type="button"
                  onClick={() => {
                    logFunctionCall('ArchitectureView.jumpToFile', { filePath });
                    onJumpToFile(filePath);
                  }}
                  className="w-full flex items-center justify-between gap-2 px-3.5 py-2 text-left text-xs font-mono text-slate-700 hover:bg-slate-50 hover:text-[#0D9488] transition-colors cursor-pointer"
                >
                  <span className="truncate">{filePath}</span>
                  <ArrowUpRight className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </button>
              ))}
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white border border-slate-200 rounded-lg overflow-hidden">
        <div className="p-6 border-b border-slate-200 space-y-1">
          <h2 className="text-base font-semibold text-[#0F172A]">
            Gemini 4 API Governance & Centralized Model Registry
          </h2>
          <p className="text-xs text-slate-500">
            Centralized in <span className="font-mono text-slate-700">backend/app/config.py</span> ·
            UI transparency notice: &ldquo;{APP_CONFIG.guardrails.aiTransparencyLabel}&rdquo;
          </p>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse text-sm">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50 text-xs font-medium text-slate-500">
                <th className="py-2.5 px-6">Model ID</th>
                <th className="py-2.5 px-4">API Version</th>
                <th className="py-2.5 px-6">Pipeline Responsibility</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {modelRows.map((m) => (
                <tr key={m.modelId} className="hover:bg-slate-50/70">
                  <td className="py-3 px-6 font-mono text-xs font-medium text-[#0F172A] whitespace-nowrap">
                    {m.modelId}
                  </td>
                  <td className="py-3 px-4 font-mono text-xs text-[#0D9488] whitespace-nowrap">
                    {m.apiVersion}
                  </td>
                  <td className="py-3 px-6 text-slate-600">{m.role}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="p-6 border-t border-slate-200 bg-slate-50/60 space-y-2">
          <h3 className="text-xs font-semibold text-[#0F172A]">
            Prohibited Gemini 4 API Parameters (Strict Enforcement)
          </h3>
          <ul className="grid grid-cols-1 md:grid-cols-2 gap-x-6 gap-y-1.5 text-xs text-slate-600">
            {APP_CONFIG.geminiModels.disallowedParameters.map((item) => (
              <li key={item} className="font-mono">
                — Do not pass {item}
              </li>
            ))}
          </ul>
        </div>
      </section>
    </div>
  );
}

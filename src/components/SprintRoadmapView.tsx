/**
 * 4-Sprint Execution Roadmap, Interactive Verification Checklist & Live Demo Script.
 *
 * Feature Overview:
 * Presents the full Sprint 1–4 execution sequence from `IMPLEMENTATION_PLAN_a8cbf8ba.md`
 * alongside clickable file deliverables, copyable CLI commands, persistent checkbox
 * verification tracking (`useChecklistProgress`), pre-sprint hackathon account/security
 * guardrails, and the < 3-minute live judging demo walkthrough.
 *
 * Use Cases:
 * 1. Sprint Execution: Copying exact `pip`, `python3`, `bash`, and `pytest` commands step
 *    by step across Sprints 1–4.
 * 2. Readiness Auditing: Checking off each sprint verification milestone and seeing live
 *    completion progress persisted across refreshes.
 * 3. Live Demo Rehearsal: Following the 4-step judging flow from Firebase Sign-In to
 *    PT-1048 triage and CSV export.
 */

import { ArrowUpRight, Check, Copy, RotateCcw } from 'lucide-react';
import { useState } from 'react';
import {
  HACKATHON_GUARDRAILS,
  LIVE_DEMO_STEPS,
  SPRINT_PLANS,
} from '../data/sprintRoadmapData';
import { SprintNumber } from '../types/projectDocs';
import { logFunctionCall } from '../utils/logger';
import { copyTextToClipboard } from '../utils/markdownGenerator';

interface SprintRoadmapViewProps {
  checkedMap: Record<string, boolean>;
  onToggleChecklistItem: (itemId: string) => void;
  onResetChecklist: () => void;
  onJumpToFile: (path: string) => void;
}

/**
 * Renders the interactive 4-sprint build plan, security checklist, and judging demo script.
 *
 * @param props - Checklist state, toggle/reset handlers, and jump-to-file navigation callback.
 * @returns Sprint execution roadmap screen.
 */
export function SprintRoadmapView({
  checkedMap,
  onToggleChecklistItem,
  onResetChecklist,
  onJumpToFile,
}: SprintRoadmapViewProps) {
  const [activeSprint, setActiveSprint] = useState<SprintNumber | 'all'>('all');
  const [copiedCmd, setCopiedCmd] = useState<string | null>(null);

  const visibleSprints =
    activeSprint === 'all'
      ? SPRINT_PLANS
      : SPRINT_PLANS.filter((sp) => sp.sprint === activeSprint);

  const totalItems = SPRINT_PLANS.reduce((sum, sp) => sum + sp.checklist.length, 0);
  const completedItems = SPRINT_PLANS.reduce(
    (sum, sp) => sum + sp.checklist.filter((c) => checkedMap[c.id]).length,
    0,
  );

  /**
   * Copies a sprint CLI command to the clipboard with confirmation feedback.
   *
   * @param command - Shell command string to copy.
   * @param key - Unique step identifier for feedback state.
   */
  const handleCopyCommand = async (command: string, key: string) => {
    logFunctionCall('SprintRoadmapView.handleCopyCommand', { key });
    const ok = await copyTextToClipboard(command, key);
    if (ok) {
      setCopiedCmd(key);
      window.setTimeout(() => setCopiedCmd(null), 1800);
    }
  };

  return (
    <div className="space-y-8">
      <section className="flex flex-wrap items-end justify-between gap-4">
        <div className="space-y-2">
          <h1 className="text-2xl font-bold text-[#0F172A] tracking-tight">
            4-Sprint Build & Deployment Plan
          </h1>
          <p className="text-sm text-slate-600 max-w-3xl leading-relaxed">
            Step-by-step build sequence, verification commands, and deliverables mapped
            directly to repository files. Checklist progress saves automatically in your
            browser.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <span className="text-xs font-mono tabular-nums text-slate-600">
            Verified: {completedItems}/{totalItems}
          </span>
          {completedItems > 0 && (
            <button
              type="button"
              onClick={onResetChecklist}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-slate-600 border border-slate-200 rounded-md hover:bg-slate-50 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Reset progress</span>
            </button>
          )}
        </div>
      </section>

      <section className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        {HACKATHON_GUARDRAILS.map((group) => (
          <div
            key={group.title}
            className="bg-white border border-slate-200 rounded-lg p-5 space-y-2.5"
          >
            <h2 className="text-sm font-semibold text-[#0F172A]">{group.title}</h2>
            <ul className="space-y-1.5 text-xs text-slate-600 leading-relaxed">
              {group.points.map((pt, idx) => (
                <li key={idx} className="flex items-start gap-2">
                  <span className="font-mono tabular-nums text-slate-400">
                    {idx + 1}.
                  </span>
                  <span>{pt}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </section>

      <div
        role="group"
        aria-label="Filter sprints"
        className="inline-flex items-center gap-0.5 p-0.5 bg-slate-200/70 rounded-md"
      >
        {(['all', 1, 2, 3, 4] as const).map((sp) => (
          <button
            key={String(sp)}
            type="button"
            onClick={() => {
              logFunctionCall('SprintRoadmapView.setActiveSprint', { sprint: sp });
              setActiveSprint(sp);
            }}
            className={`px-3.5 py-1.5 text-xs font-medium rounded transition-colors cursor-pointer whitespace-nowrap ${
              activeSprint === sp
                ? 'bg-white text-[#0F172A] shadow-xs'
                : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            {sp === 'all' ? 'All Sprints' : `Sprint ${sp}`}
          </button>
        ))}
      </div>

      <div className="space-y-6">
        {visibleSprints.map((sprint) => {
          const sprintDone = sprint.checklist.filter((c) => checkedMap[c.id]).length;
          return (
            <section
              key={sprint.sprint}
              className="bg-white border border-slate-200 rounded-lg divide-y divide-slate-200"
            >
              <div className="p-6 flex flex-wrap items-start justify-between gap-4">
                <div className="space-y-1.5 max-w-3xl">
                  <div className="text-xs font-mono tabular-nums text-[#0D9488] font-medium">
                    Sprint {sprint.sprint} · {sprintDone}/{sprint.checklist.length} verified
                  </div>
                  <h2 className="text-lg font-semibold text-[#0F172A]">
                    {sprint.title}
                  </h2>
                  <p className="text-sm text-slate-600 leading-relaxed">
                    {sprint.goal}
                  </p>
                </div>
              </div>

              <div className="p-6 space-y-5">
                <h3 className="text-xs font-semibold text-slate-500">
                  Execution Steps & Commands
                </h3>
                <div className="space-y-4">
                  {sprint.steps.map((step) => (
                    <div key={step.stepCode} className="space-y-2">
                      <div className="flex flex-wrap items-baseline gap-2">
                        <span className="font-mono tabular-nums text-xs font-semibold text-[#0F172A]">
                          Step {step.stepCode}
                        </span>
                        <span className="text-sm font-semibold text-[#0F172A]">
                          {step.title}
                        </span>
                      </div>
                      <p className="text-xs text-slate-600 leading-relaxed max-w-3xl">
                        {step.details}
                      </p>
                      {step.command && (
                        <div className="flex items-start justify-between gap-3 p-3 bg-[#0F172A] text-teal-200 rounded-md font-mono text-xs overflow-x-auto">
                          <code className="break-all">{step.command}</code>
                          <button
                            type="button"
                            onClick={() => handleCopyCommand(step.command!, step.stepCode)}
                            aria-label={`Copy command for Step ${step.stepCode}`}
                            className="inline-flex items-center gap-1 text-slate-300 hover:text-white shrink-0 cursor-pointer"
                          >
                            {copiedCmd === step.stepCode ? (
                              <Check className="w-3.5 h-3.5 text-teal-300" aria-hidden="true" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                            )}
                            <span>{copiedCmd === step.stepCode ? 'Copied' : 'Copy'}</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="p-6 grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="space-y-3">
                  <h3 className="text-xs font-semibold text-slate-500">
                    Sprint {sprint.sprint} Verification Checklist
                  </h3>
                  <div className="space-y-2.5">
                    {sprint.checklist.map((item) => {
                      const isChecked = Boolean(checkedMap[item.id]);
                      return (
                        <label
                          key={item.id}
                          className="flex items-start gap-3 text-sm cursor-pointer select-none"
                        >
                          <input
                            type="checkbox"
                            checked={isChecked}
                            onChange={() => onToggleChecklistItem(item.id)}
                            className="mt-1 w-4 h-4 rounded border-slate-300 text-[#0D9488] focus:ring-[#0D9488] cursor-pointer"
                          />
                          <div>
                            <div
                              className={`text-xs font-medium ${
                                isChecked
                                  ? 'line-through text-slate-400'
                                  : 'text-slate-800'
                              }`}
                            >
                              {item.label}
                            </div>
                            <div className="text-[11px] font-mono text-slate-500 mt-0.5">
                              {item.verificationHint}
                            </div>
                          </div>
                        </label>
                      );
                    })}
                  </div>
                </div>

                <div className="space-y-3">
                  <h3 className="text-xs font-semibold text-slate-500">
                    Sprint {sprint.sprint} Files ({sprint.keyFiles.length})
                  </h3>
                  <div className="flex flex-wrap gap-x-4 gap-y-2">
                    {sprint.keyFiles.map((filePath) => (
                      <button
                        key={filePath}
                        type="button"
                        onClick={() => {
                          logFunctionCall('SprintRoadmapView.jumpSprintFile', {
                            filePath,
                          });
                          onJumpToFile(filePath);
                        }}
                        className="inline-flex items-center gap-1 font-mono text-xs text-[#0D9488] hover:underline cursor-pointer"
                      >
                        <span>{filePath}</span>
                        <ArrowUpRight className="w-3 h-3" aria-hidden="true" />
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>
          );
        })}
      </div>

      <section className="bg-white border border-slate-200 rounded-lg p-6 space-y-4">
        <div>
          <h2 className="text-base font-semibold text-[#0F172A]">
            Final Live Judging Demo Flow (&lt; 3 Minutes)
          </h2>
          <p className="text-xs text-slate-500 mt-0.5">
            End-to-end demonstration sequence anchored on PII 422 rejection and subject{' '}
            <span className="font-mono text-slate-700">PT-1048</span>.
          </p>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-4">
          {LIVE_DEMO_STEPS.map((item) => (
            <div
              key={item.step}
              className="p-4 border border-slate-200 rounded-md space-y-1.5"
            >
              <div className="font-mono tabular-nums text-xs font-semibold text-[#0D9488]">
                Step 0{item.step}
              </div>
              <div className="text-sm font-semibold text-[#0F172A]">
                {item.title}
              </div>
              <p className="text-xs text-slate-600 leading-relaxed">
                {item.detail}
              </p>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
}

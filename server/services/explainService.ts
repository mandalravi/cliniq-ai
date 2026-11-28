/**
 * Gemini 4 Structured Explanation, `gemini-decision-1` Fast Gating & Executive Summary Service.
 *
 * Feature Overview:
 * Orchestrates the complete Sprint 3 reasoning pipeline from `IMPLEMENTATION_PLAN_a8cbf8ba.md`:
 *   1. Loads versioned prompt templates from `/prompts/explain_finding.md` and
 *      `/prompts/summarise_report.md`.
 *   2. Checks the deterministic SHA-256 explanation cache (`getCachedExplanation`) so
 *      repeat runs reuse grounded outputs with zero additional token billing.
 *   3. Invokes `gemini-decision-1` via `ai.decisions.create` on `v1beta` for calibrated
 *      zero-output-token triage urgency and immediate-review gating (`score` + `noul`).
 *   4. Invokes `gemini-4-hydrogen` via `ai.models.generateContent` (`v1`) with strict
 *      `responseSchema` (`Type.OBJECT`), `ThinkingLevel.LOW`, and NO deprecated sampling
 *      parameters (`temperature`, `topP`, `topK`, `thinkingBudget`).
 *   5. Validates every numeric citation through `validateExplanationGrounding` and logs
 *      every GenAI call at INFO level with inline data stripped.
 *
 * Use Cases:
 * 1. Individual Finding Grounded Explanation: Enriching all machine findings in a run
 *    with bounded concurrency and deterministic cache lookup.
 * 2. Executive Run Synthesis: Generating a concise clinical QA briefing over all
 *    flagged subjects and severity counts.
 */

import fs from 'node:fs';
import path from 'node:path';
import { ThinkingLevel, Type } from '@google/genai';
import { SERVER_CONFIG } from '../config/serverConfig';
import {
  DecisionGatingResult,
  EnrichedFinding,
  ExecutiveSummaryPayload,
  ExplanationRecord,
  FindingRecord,
  RunKpis,
} from '../types/clinicalTypes';
import { logServerCall, logServerGenAiCall } from '../utils/serverLogger';
import {
  computeExplanationCacheKey,
  validateExplanationGrounding,
} from './citationValidator';
import { getDecisionsClient, getGeminiClient } from './geminiClient';
import {
  getCachedExplanation,
  setCachedExplanation,
} from './storeService';

const URGENCY_RUBRIC = [
  'Low data-hygiene discrepancy: routine query at next site monitoring cycle.',
  'Moderate protocol or unit discrepancy: verify with clinical data management within 48 hours.',
  'High-priority safety reconciliation or implausible critical measurement: escalate immediately for medical monitor verification.',
];

/**
 * Reads a versioned prompt template from the `/prompts` directory.
 *
 * @param filename - Prompt filename inside `/prompts` (e.g. `explain_finding.md`).
 * @returns UTF-8 Markdown prompt template string.
 */
function loadPromptTemplate(filename: string): string {
  const promptsDir = path.resolve(process.cwd(), 'prompts');
  const resolved = path.resolve(promptsDir, filename);
  if (!resolved.startsWith(promptsDir + path.sep)) {
    throw new Error('Invalid prompt template path.');
  }
  return fs.readFileSync(resolved, 'utf8');
}

/**
 * Evaluates a finding's triage urgency and immediate-escalation probability using
 * `gemini-decision-1` (`v1beta`, zero output tokens).
 *
 * @param finding - Machine-detected `FindingRecord`.
 * @returns Calibrated `DecisionGatingResult`.
 */
async function gateFindingWithDecisionsApi(
  finding: FindingRecord,
): Promise<DecisionGatingResult> {
  const decisionsAi = getDecisionsClient();
  const payloadText = JSON.stringify({
    subject_id: finding.subject_id,
    rule_id: finding.rule_id,
    category: finding.category,
    severity: finding.severity,
    detection_method: finding.detection_method,
    evidence_summary: finding.evidence_summary,
    evidence: finding.evidence,
  });

  const questions = {
    needs_immediate_escalation: {
      type: 'noul' as const,
      instructions:
        'Does this clinical trial data quality finding require immediate high-priority escalation to a medical monitor or safety lead?',
      criteria: {
        true_description:
          'Physiologically implausible lab value, extreme critical outlier, serious/mild AE mismatch, or rising transaminases paired with a drug-related hepatic AE.',
        false_description:
          'Routine missing field, duplicate record, missing visit window, unit conversion discrepancy, or isolated date discrepancy without acute safety signal.',
      },
    },
    triage_urgency: {
      type: 'score' as const,
      instructions:
        'Rate the clinical data quality triage urgency of this finding from lowest (0) to highest (2).',
      criteria: URGENCY_RUBRIC,
    },
  };

  const startedAt = Date.now();
  const result = await decisionsAi.decisions.create({
    model: SERVER_CONFIG.gemini.decisionModelId,
    input: [{ type: 'text', text: payloadText }],
    questions,
  });
  const latencyMs = Date.now() - startedAt;

  logServerGenAiCall({
    operation: 'decisions.create',
    model: SERVER_CONFIG.gemini.decisionModelId,
    latencyMs,
    prompt: payloadText,
    config: { apiVersion: SERVER_CONFIG.gemini.decisionApiVersion, questionKeys: Object.keys(questions) },
    output: result.answers ?? null,
  });

  const noulAns = result.answers?.needs_immediate_escalation;
  const scoreAns = result.answers?.triage_urgency;

  const immediateProb =
    noulAns?.type === 'noul' ? Number(noulAns.noul.toFixed(3)) : 0.5;
  const urgencyScore =
    scoreAns?.type === 'score' ? Number(scoreAns.score.toFixed(3)) : 1.0;
  const normalizedUrgency = Number(
    (urgencyScore / (URGENCY_RUBRIC.length - 1)).toFixed(3),
  );
  const confidence =
    scoreAns?.type === 'score'
      ? Number(scoreAns.confidence.toFixed(3))
      : noulAns?.type === 'noul'
        ? Number(noulAns.confidence.toFixed(3))
        : 0.5;

  let topLabel = URGENCY_RUBRIC[Math.round(urgencyScore)] ?? URGENCY_RUBRIC[1];
  if (scoreAns?.type === 'score' && scoreAns.probabilities && scoreAns.legend) {
    const topKey = Object.entries(scoreAns.probabilities).sort(
      ([, a], [, b]) => b - a,
    )[0]?.[0];
    if (topKey && scoreAns.legend[topKey]) {
      topLabel = scoreAns.legend[topKey];
    }
  }

  return {
    model: SERVER_CONFIG.gemini.decisionModelId,
    urgency_score: urgencyScore,
    normalized_urgency: normalizedUrgency,
    immediate_review_probability: immediateProb,
    confidence,
    top_urgency_label: topLabel,
    latency_ms: latencyMs,
    total_output_tokens: 0,
  };
}

/**
 * Generates a schema-enforced, citation-validated explanation for a single finding,
 * consulting the SHA-256 explanation cache first.
 *
 * @param finding - Machine-detected `FindingRecord`.
 * @param promptTemplate - Loaded content of `/prompts/explain_finding.md`.
 * @returns Cached or freshly generated `ExplanationRecord`.
 */
export async function explainSingleFinding(
  finding: FindingRecord,
  promptTemplate: string,
): Promise<ExplanationRecord> {
  logServerCall('explainService.explainSingleFinding', {
    finding_id: finding.finding_id,
    subject_id: finding.subject_id,
    rule_id: finding.rule_id,
  });

  const cacheKey = computeExplanationCacheKey(finding);
  const cached = getCachedExplanation(cacheKey);
  if (cached) {
    return {
      ...cached,
      finding_id: finding.finding_id,
      cache_hit: true,
    };
  }

  // Run fast Decisions API triage gating and Gemini 4 structured explanation
  const gating = await gateFindingWithDecisionsApi(finding);
  const ai = getGeminiClient();

  const findingPayload = JSON.stringify(
    {
      finding_id: finding.finding_id,
      subject_id: finding.subject_id,
      category: finding.category,
      rule_id: finding.rule_id,
      severity: finding.severity,
      detection_method: finding.detection_method,
      evidence_summary: finding.evidence_summary,
      evidence: finding.evidence,
      triage_gating: {
        urgency_score: gating.urgency_score,
        immediate_review_probability: gating.immediate_review_probability,
      },
    },
    null,
    2,
  );

  const requestConfig = {
    systemInstruction: promptTemplate,
    responseMimeType: 'application/json',
    thinkingConfig: {
      thinkingLevel: ThinkingLevel.LOW,
    },
    responseSchema: {
      type: Type.OBJECT,
      properties: {
        plain_english_summary: {
          type: Type.STRING,
          description: 'Concise plain-English summary in 60 words or fewer using only grounded evidence.',
        },
        why_it_may_matter: {
          type: Type.STRING,
          description: 'Cautious clinical data quality significance without making diagnoses.',
        },
        confidence: {
          type: Type.STRING,
          enum: ['low', 'medium', 'high'],
        },
        suggested_next_checks: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        assumptions_or_limits: {
          type: Type.STRING,
        },
        evidence_cited: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
      },
      required: [
        'plain_english_summary',
        'why_it_may_matter',
        'confidence',
        'suggested_next_checks',
        'assumptions_or_limits',
        'evidence_cited',
      ],
    },
  };

  const startedAt = Date.now();
  const response = await ai.models.generateContent({
    model: SERVER_CONFIG.gemini.explanationModelId,
    contents: `Analyze this clinical trial data quality finding and return grounded JSON:\n${findingPayload}`,
    config: requestConfig,
  });
  const latencyMs = Date.now() - startedAt;

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error(`Empty response from ${SERVER_CONFIG.gemini.explanationModelId}`);
  }

  const parsed = JSON.parse(rawText) as {
    plain_english_summary: string;
    why_it_may_matter: string;
    confidence: 'low' | 'medium' | 'high';
    suggested_next_checks: string[];
    assumptions_or_limits: string;
    evidence_cited: string[];
  };

  logServerGenAiCall({
    operation: 'models.generateContent.explainFinding',
    model: SERVER_CONFIG.gemini.explanationModelId,
    latencyMs,
    prompt: findingPayload,
    config: {
      responseMimeType: requestConfig.responseMimeType,
      thinkingLevel: 'LOW',
    },
    output: parsed,
  });

  const validated = validateExplanationGrounding(finding, parsed);

  const record: ExplanationRecord = {
    cache_key: cacheKey,
    finding_id: finding.finding_id,
    model_id: SERVER_CONFIG.gemini.explanationModelId,
    cache_hit: false,
    is_valid: validated.is_valid,
    grounding_notes: validated.notes,
    gating,
    explanation: validated.payload,
    created_at: new Date().toISOString(),
  };

  setCachedExplanation(record);
  return record;
}

/**
 * Generates explanations for all findings in a run using bounded concurrency.
 *
 * @param findings - Array of machine-detected `FindingRecord` items.
 * @returns Array of `EnrichedFinding` records with grounded explanations attached.
 */
export async function explainAllFindings(
  findings: FindingRecord[],
): Promise<EnrichedFinding[]> {
  logServerCall('explainService.explainAllFindings', {
    findingCount: findings.length,
    concurrency: SERVER_CONFIG.gemini.explanationConcurrency,
  });

  const promptTemplate = loadPromptTemplate('explain_finding.md');
  const results: EnrichedFinding[] = new Array(findings.length);
  const queue = findings.map((finding, index) => ({ finding, index }));

  const worker = async () => {
    while (queue.length > 0) {
      const next = queue.shift();
      if (!next) break;
      const explanation = await explainSingleFinding(next.finding, promptTemplate);
      results[next.index] = {
        ...next.finding,
        explanation,
        reviews: [],
        latest_review: null,
      };
    }
  };

  const workerCount = Math.min(
    SERVER_CONFIG.gemini.explanationConcurrency,
    Math.max(1, findings.length),
  );
  await Promise.all(Array.from({ length: workerCount }, () => worker()));

  return results;
}

/**
 * Generates an executive run-level summary over all findings and KPIs using
 * `/prompts/summarise_report.md` and `gemini-4-hydrogen`.
 *
 * @param runId - Parent analysis run ID.
 * @param kpis - Computed run KPIs.
 * @param categoryBreakdown - Finding counts grouped by category.
 * @param findings - Enriched finding list.
 * @returns Structured `ExecutiveSummaryPayload`.
 */
export async function generateExecutiveSummary(
  runId: string,
  kpis: RunKpis,
  categoryBreakdown: Array<{ category: string; count: number }>,
  findings: EnrichedFinding[],
): Promise<ExecutiveSummaryPayload> {
  logServerCall('explainService.generateExecutiveSummary', {
    runId,
    potentialFlags: kpis.potential_flags,
  });

  const ai = getGeminiClient();
  const systemPrompt = loadPromptTemplate('summarise_report.md');

  const summaryInput = JSON.stringify(
    {
      run_id: runId,
      kpis,
      category_breakdown: categoryBreakdown,
      findings: findings.map((f) => ({
        subject_id: f.subject_id,
        severity: f.severity,
        category: f.category,
        rule_id: f.rule_id,
        evidence_summary: f.evidence_summary,
      })),
    },
    null,
    2,
  );

  const startedAt = Date.now();
  const response = await ai.models.generateContent({
    model: SERVER_CONFIG.gemini.summaryModelId,
    contents: `Generate an executive clinical data quality run summary for this synthetic trial run:\n${summaryInput}`,
    config: {
      systemInstruction: systemPrompt,
      responseMimeType: 'application/json',
      thinkingConfig: {
        thinkingLevel: ThinkingLevel.LOW,
      },
      responseSchema: {
        type: Type.OBJECT,
        properties: {
          overview: { type: Type.STRING },
          key_themes: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          top_review_priorities: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          limitations_note: { type: Type.STRING },
        },
        required: [
          'overview',
          'key_themes',
          'top_review_priorities',
          'limitations_note',
        ],
      },
    },
  });
  const latencyMs = Date.now() - startedAt;

  const rawText = (response.text ?? '').trim();
  if (!rawText) {
    throw new Error(`Empty executive summary response from ${SERVER_CONFIG.gemini.summaryModelId}`);
  }

  const parsed = JSON.parse(rawText) as {
    overview: string;
    key_themes: string[];
    top_review_priorities: string[];
    limitations_note: string;
  };

  logServerGenAiCall({
    operation: 'models.generateContent.summariseReport',
    model: SERVER_CONFIG.gemini.summaryModelId,
    latencyMs,
    prompt: summaryInput,
    config: { responseMimeType: 'application/json', thinkingLevel: 'LOW' },
    output: parsed,
  });

  return {
    ...parsed,
    model_id: SERVER_CONFIG.gemini.summaryModelId,
    generated_at: new Date().toISOString(),
  };
}

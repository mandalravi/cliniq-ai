/**
 * Deterministic Explanation Cache Key & Evidence Citation Grounding Validator.
 *
 * Feature Overview:
 * Implements two critical reliability guardrails from Sprint 3.2 of the ClinIQ AI
 * Implementation Plan:
 *   1. `computeExplanationCacheKey`: Computes a deterministic SHA-256 hash over
 *      `{rule_id, severity, evidence}` so repeat runs hit the explanation cache without
 *      re-billing Gemini tokens.
 *   2. `validateExplanationGrounding`: Extracts numeric literals from `evidence_cited`
 *      and `plain_english_summary` and checks that every cited number exists in the
 *      finding's input evidence (or subject ID / structured evidence text). Any ungrounded
 *      hallucinated number marks `is_valid = false` and replaces the summary with the
 *      exact guardrail fallback string.
 *
 * Use Cases:
 * 1. Cost & Latency Control: Avoiding redundant Gemini calls on repeat analysis runs.
 * 2. Hallucination Prevention: Blocking invented numeric figures before they reach a
 *    clinical QA reviewer.
 */

import crypto from 'node:crypto';
import { SERVER_CONFIG } from '../config/serverConfig';
import {
  FindingRecord,
  GeminiExplanationPayload,
} from '../types/clinicalTypes';
import { logServerCall } from '../utils/serverLogger';

/**
 * Computes a deterministic SHA-256 cache key for a finding's `{rule_id, severity, evidence}`.
 *
 * @param finding - Machine-detected `FindingRecord`.
 * @returns Hexadecimal SHA-256 digest string.
 */
export function computeExplanationCacheKey(finding: FindingRecord): string {
  logServerCall('citationValidator.computeExplanationCacheKey', {
    finding_id: finding.finding_id,
    rule_id: finding.rule_id,
  });
  const canonical = JSON.stringify({
    rule_id: finding.rule_id,
    severity: finding.severity,
    subject_id: finding.subject_id,
    evidence: finding.evidence,
  });
  return crypto.createHash('sha256').update(canonical).digest('hex');
}

/**
 * Extracts normalized numeric tokens (integers and decimals, including signed values)
 * from a text block.
 *
 * @param text - Input text to scan.
 * @returns Set of normalized numeric string values (e.g. `"-13.8"`, `"295"`, `"8"`).
 */
function extractNumericTokens(text: string): Set<string> {
  const matches = text.match(/-?\d+(?:\.\d+)?/g) ?? [];
  const normalized = new Set<string>();
  for (const raw of matches) {
    const num = Number(raw);
    if (Number.isFinite(num)) {
      normalized.add(String(num));
      // Also record absolute value so negative numbers cited as "13.8" or "-13.8" match cleanly
      normalized.add(String(Math.abs(num)));
    }
  }
  return normalized;
}

/**
 * Validates that numeric literals cited in `evidence_cited` and `plain_english_summary`
 * are grounded in the finding's evidence payload. If an ungrounded numeric citation is
 * found, returns `is_valid = false` and applies the deterministic guardrail fallback.
 *
 * @param finding - Original machine-detected `FindingRecord`.
 * @param candidate - Parsed JSON explanation returned by Gemini 4.
 * @returns Validation outcome containing `is_valid`, `notes`, and safe `payload`.
 */
export function validateExplanationGrounding(
  finding: FindingRecord,
  candidate: GeminiExplanationPayload,
): {
  is_valid: boolean;
  notes: string[];
  payload: GeminiExplanationPayload;
} {
  logServerCall('citationValidator.validateExplanationGrounding', {
    finding_id: finding.finding_id,
    citedCount: candidate.evidence_cited.length,
  });

  // Build corpus of all allowed numeric tokens present in the finding's ground evidence
  const sourceCorpus = [
    finding.subject_id,
    finding.rule_id,
    finding.evidence_summary,
    ...finding.evidence.map((ev) =>
      `${ev.field} ${ev.value ?? ''} ${ev.expected} row ${ev.source_row}`,
    ),
  ].join(' ');

  const allowedNumbers = extractNumericTokens(sourceCorpus);
  // Allow trivial small grammatical counts (e.g. "3 consecutive visits", "2 records")
  allowedNumbers.add('0');
  allowedNumbers.add('1');
  allowedNumbers.add('2');
  allowedNumbers.add('3');

  const citedText = [
    candidate.plain_english_summary,
    ...candidate.evidence_cited,
  ].join(' ');
  const citedNumbers = extractNumericTokens(citedText);

  const ungrounded: string[] = [];
  for (const token of citedNumbers) {
    if (!allowedNumbers.has(token)) {
      ungrounded.push(token);
    }
  }

  if (ungrounded.length > 0) {
    return {
      is_valid: false,
      notes: [
        `Blocked ungrounded numeric literal(s) not found in evidence: ${ungrounded.join(', ')}`,
      ],
      payload: {
        plain_english_summary: SERVER_CONFIG.guardrails.fallbackExplanationMessage,
        why_it_may_matter:
          'Inspect the verified machine evidence table directly before making a review decision.',
        confidence: 'low',
        suggested_next_checks: [
          'Inspect raw source rows in the Machine Evidence table.',
          'Verify discrepancy directly with site data management or EDC records.',
        ],
        assumptions_or_limits:
          'Automated explanation suppressed by evidence citation grounding validator.',
        evidence_cited: finding.evidence.map(
          (ev) => `${ev.field}=${ev.value ?? 'null'} (row ${ev.source_row})`,
        ),
      },
    };
  }

  return {
    is_valid: true,
    notes: [
      `Verified ${citedNumbers.size} numeric citation token(s) against source evidence rows.`,
    ],
    payload: candidate,
  };
}

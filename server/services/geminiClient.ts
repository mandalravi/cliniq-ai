/**
 * Server-Side `@google/genai` SDK Client Factory (`v1` and `v1beta`).
 *
 * Feature Overview:
 * Instantiates and caches two strictly server-side `@google/genai` SDK clients using
 * `process.env.GEMINI_API_KEY`:
 *   1. `getGeminiClient()`: Standard `v1` client for `gemini-4-hydrogen` structured JSON
 *      explanations and executive run summaries.
 *   2. `getDecisionsClient()`: Dedicated `v1beta` client required by the Decisions API
 *      (`ai.decisions.create`) for `gemini-decision-1`.
 *
 * Both clients set the required `'User-Agent': 'aistudio-build'` telemetry header and
 * throw a clear error if `GEMINI_API_KEY` is absent in the server environment.
 *
 * Use Cases:
 * 1. Gemini 4 Explanations: Invoked by `explainService.ts` for schema-enforced JSON.
 * 2. Fast Triage Gating: Invoked by `explainService.ts` for zero-output-token scoring.
 */

import { GoogleGenAI } from '@google/genai';
import { SERVER_CONFIG } from '../config/serverConfig';
import { logServerCall } from '../utils/serverLogger';

let cachedV1Client: GoogleGenAI | null = null;
let cachedV1BetaClient: GoogleGenAI | null = null;

/**
 * Validates that `GEMINI_API_KEY` is configured in the server environment.
 *
 * @returns Trimmed server-side Gemini API key.
 */
function requireServerApiKey(): string {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) {
    throw new Error(
      'GEMINI_API_KEY is not configured on the server. Configure it in Settings > Secrets to enable Gemini 4 reasoning.',
    );
  }
  return key;
}

/**
 * Returns the shared `v1` `GoogleGenAI` client for `gemini-4-hydrogen` generation calls.
 *
 * @returns Configured server-side `GoogleGenAI` instance.
 */
export function getGeminiClient(): GoogleGenAI {
  logServerCall('geminiClient.getGeminiClient', { apiVersion: 'v1' });
  if (!cachedV1Client) {
    cachedV1Client = new GoogleGenAI({
      apiKey: requireServerApiKey(),
      httpOptions: {
        headers: {
          'User-Agent': SERVER_CONFIG.gemini.userAgent,
        },
      },
    });
  }
  return cachedV1Client;
}

/**
 * Returns the shared `v1beta` `GoogleGenAI` client used by `v1beta`-scoped APIs
 * such as `gemini-3.8-flash-lite-tts` (`speechConfig` / `speechMetadata`) and `gemini-decision-1`.
 *
 * @returns Configured `v1beta` `GoogleGenAI` instance.
 */
export function getV1BetaClient(): GoogleGenAI {
  logServerCall('geminiClient.getV1BetaClient', {
    apiVersion: SERVER_CONFIG.gemini.decisionApiVersion,
  });
  if (!cachedV1BetaClient) {
    cachedV1BetaClient = new GoogleGenAI({
      apiKey: requireServerApiKey(),
      apiVersion: SERVER_CONFIG.gemini.decisionApiVersion,
      httpOptions: {
        headers: {
          'User-Agent': SERVER_CONFIG.gemini.userAgent,
        },
      },
    });
  }
  return cachedV1BetaClient;
}

/**
 * Returns the dedicated `v1beta` `GoogleGenAI` client required by `ai.decisions.create`
 * (`gemini-decision-1`).
 *
 * @returns Configured `v1beta` `GoogleGenAI` instance.
 */
export function getDecisionsClient(): GoogleGenAI {
  logServerCall('geminiClient.getDecisionsClient', {
    apiVersion: SERVER_CONFIG.gemini.decisionApiVersion,
  });
  return getV1BetaClient();
}

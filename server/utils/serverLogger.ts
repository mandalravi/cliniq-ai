/**
 * Server-Side Structured INFO Logging & Inline-Data Sanitizer.
 *
 * Feature Overview:
 * Provides standardized `console.info` instrumentation for all Express route handlers,
 * clinical detection functions, ingestion pipelines, and server-side `@google/genai`
 * calls. Recursively strips inline binary/base64 blobs (`inlineData`, `inline_data`,
 * raw data URIs, and secrets) so logs remain transparent, auditable, and safe.
 *
 * Use Cases:
 * 1. Function Call Auditing: Recording function names and sanitized parameters at INFO
 *    level across ingestion, detection, validation, and report generation.
 * 2. GenAI Call Auditing: Logging model name, prompt text, request config, and parsed
 *    output for every `gemini-decision-1` and `gemini-4-hydrogen` call with inline data
 *    stripped.
 */

const STRIPPED_KEYS = new Set([
  'inlineData',
  'inline_data',
  'bytesBase64Encoded',
  'apiKey',
  'authorization',
  'token',
]);

/**
 * Recursively strips inline binary data, data URIs, and sensitive tokens from log payloads.
 *
 * @param value - Value to sanitize.
 * @param depth - Recursion guard depth.
 * @returns Log-safe sanitized clone.
 */
export function stripServerInlineData(value: unknown, depth = 0): unknown {
  if (depth > 6) {
    return '[MaxDepth]';
  }
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    if (value.startsWith('data:') && value.includes(';base64,')) {
      return `[StrippedDataURI length=${value.length}]`;
    }
    if (value.length > 800) {
      return `${value.slice(0, 400)}... [truncated total=${value.length} chars]`;
    }
    return value;
  }
  if (typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    if (value.length > 25) {
      return [
        ...value.slice(0, 10).map((item) => stripServerInlineData(item, depth + 1)),
        `... [${value.length - 10} more items omitted]`,
      ];
    }
    return value.map((item) => stripServerInlineData(item, depth + 1));
  }

  const record = value as Record<string, unknown>;
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(record)) {
    if (STRIPPED_KEYS.has(k)) {
      out[k] = '[Stripped]';
    } else {
      out[k] = stripServerInlineData(v, depth + 1);
    }
  }
  return out;
}

/**
 * Logs a server function call at INFO level with sanitized parameters.
 *
 * @param fnName - Qualified function identifier.
 * @param params - Key-value parameters passed into the function.
 * @returns void
 */
export function logServerCall(
  fnName: string,
  params: Record<string, unknown> = {},
): void {
  console.info(`[INFO][server] ${fnName}`, JSON.stringify(stripServerInlineData(params)));
}

/**
 * Logs a server-side `@google/genai` invocation at INFO level including model, prompt,
 * configuration, and output with inline data stripped.
 *
 * @param entry - Structured GenAI request/response payload.
 * @returns void
 */
export function logServerGenAiCall(entry: {
  operation: string;
  model: string;
  prompt: unknown;
  config?: unknown;
  output?: unknown;
  latencyMs?: number;
}): void {
  console.info(
    `[INFO][genai][${entry.operation}]`,
    JSON.stringify(
      stripServerInlineData({
        model: entry.model,
        latencyMs: entry.latencyMs,
        prompt: entry.prompt,
        config: entry.config ?? {},
        output: entry.output ?? null,
      }),
    ),
  );
}

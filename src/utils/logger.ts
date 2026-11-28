/**
 * Structured Info Logging & Inline-Data Redaction Utility.
 *
 * Feature Overview:
 * Provides standardized `console.info` instrumentation for function invocations and
 * generative AI calls across the application. All logged payloads pass through a
 * recursive sanitizer that strips binary/base64 inline data blobs (`inlineData`,
 * `inline_data`, data URIs, and oversized raw buffers) so logs remain legible,
 * lightweight, and safe for auditing.
 *
 * Use Cases:
 * 1. Function Tracing: Logging every application utility, filter, navigation handler,
 *    and Markdown generator invocation alongside its sanitized arguments.
 * 2. GenAI Call Auditing: Logging any generative AI request (`model`, `prompt`, `config`)
 *    and response output with inline binary payloads automatically redacted.
 * 3. Debugging & Verification: Allowing engineers inspecting browser developer tools to
 *    trace state transitions and data transformations deterministically.
 */

const INLINE_DATA_KEYS = new Set(['inlineData', 'inline_data', 'data', 'bytesBase64Encoded']);

/**
 * Recursively strips inline binary/base64 payloads and data URLs from an arbitrary value
 * so logged metadata stays compact and clean.
 *
 * @param value - Any value (primitive, array, or plain object) to sanitize before logging.
 * @param depth - Current recursion depth to prevent circular traversal issues.
 * @returns A cloned, log-safe representation with inline binary data replaced by a marker.
 */
export function stripInlineData(value: unknown, depth = 0): unknown {
  if (depth > 6) {
    return '[MaxDepthReached]';
  }
  if (value === null || value === undefined) {
    return value;
  }
  if (typeof value === 'string') {
    if (value.startsWith('data:') && value.includes(';base64,')) {
      return `[StrippedDataURI length=${value.length}]`;
    }
    if (value.length > 600) {
      return `${value.slice(0, 300)}... [truncated total=${value.length} chars]`;
    }
    return value;
  }
  if (typeof value !== 'object') {
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => stripInlineData(item, depth + 1));
  }

  const record = value as Record<string, unknown>;
  const sanitized: Record<string, unknown> = {};
  for (const [key, entry] of Object.entries(record)) {
    if (INLINE_DATA_KEYS.has(key)) {
      sanitized[key] = '[StrippedInlineData]';
    } else {
      sanitized[key] = stripInlineData(entry, depth + 1);
    }
  }
  return sanitized;
}

/**
 * Logs a function invocation at INFO level along with its sanitized parameter payload.
 *
 * @param functionName - Name of the invoked function or handler.
 * @param params - Key-value map of arguments supplied to the function.
 * @returns void
 */
export function logFunctionCall(
  functionName: string,
  params: Record<string, unknown> = {},
): void {
  console.info(`[INFO][fn] ${functionName}`, stripInlineData(params));
}

/**
 * Logs a generative AI request and output at INFO level with model, prompt, config,
 * and output fields sanitized to strip inline data payloads.
 *
 * @param payload - Structured GenAI telemetry including model, prompt, config, and output.
 * @returns void
 */
export function logGenAiCall(payload: {
  model: string;
  prompt: unknown;
  config?: unknown;
  output?: unknown;
}): void {
  console.info('[INFO][genai]', {
    model: payload.model,
    prompt: stripInlineData(payload.prompt),
    config: stripInlineData(payload.config ?? {}),
    output: stripInlineData(payload.output ?? null),
  });
}

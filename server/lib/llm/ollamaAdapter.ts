import { z, ZodError, type ZodTypeAny } from 'zod';
import { validateWithSchema } from '../llmOutputValidation';

type OllamaGenerateOptions = {
  model?: string;
  url?: string;
  temperature?: number;
  maxRetries?: number;
  // Context window in tokens. Ollama keeps half of it free for the answer:
  // a prompt longer than numCtx / 2 is cut from the front, silently.
  numCtx?: number;
  // Only sent when set; otherwise the model's default applies. For thinking
  // models (qwen3.5) false skips the thinking step, which is slow on a CPU.
  think?: boolean;
};

// Ollama's `format` takes a JSON Schema and only lets the model write tokens
// that fit it (constrained decoding). Input mode: what the model has to send,
// so fields with defaults stay optional. Refinements (e.g. distinct options)
// cannot be expressed in JSON Schema; Zod still checks them afterwards.
export function schemaToFormat(schema: ZodTypeAny): Record<string, unknown> {
  const { $schema: _draft, ...format } = z.toJSONSchema(schema, {
    io: 'input',
    unrepresentable: 'any',
  });
  return format;
}

// Ollama's default is 4096, which allowed only 2,050 prompt tokens; the MCQ
// prompt was 5,773 tokens and lost its instructions.
export const DEFAULT_NUM_CTX = 8192;

/**
 * The num_ctx to use: the caller's value, else OLLAMA_NUM_CTX, else the default.
 * Reads the environment itself, so no caller can forget to pass it.
 */
export function resolveNumCtx(explicit?: number): number {
  if (explicit !== undefined) return explicit;
  const envValue = process.env.OLLAMA_NUM_CTX;
  if (envValue === undefined || envValue === '') return DEFAULT_NUM_CTX;
  const parsed = Number(envValue);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(
      `OLLAMA_NUM_CTX must be a positive integer, got "${envValue}"`
    );
  }
  return parsed;
}

/** Largest prompt (in tokens) Ollama keeps uncut for a given num_ctx. */
export function promptTokenLimit(numCtx: number): number {
  return Math.floor(numCtx / 2) + 2;
}

type OllamaCallResult = {
  response: string;
  promptTokens?: number;
  outputTokens?: number;
};

export type AttemptInfo = {
  /** 0-based attempt index. */
  attempt: number;
  ok: boolean;
  /** 'parse' for JSON.parse errors, 'schema' for Zod errors. Absent when ok. */
  errorKind?: 'parse' | 'schema';
  errorMessage?: string;
  /** Time spent in the Ollama call only. */
  durationMs: number;
  promptTokens?: number;
  outputTokens?: number;
  /** The model's raw text. */
  raw: string;
};

async function callOllama(
  prompt: string,
  opts: OllamaGenerateOptions,
  format?: Record<string, unknown>
): Promise<OllamaCallResult> {
  const url = opts.url ?? process.env.OLLAMA_URL ?? 'http://localhost:11434';
  const model = opts.model ?? process.env.OLLAMA_MODEL ?? 'qwen2:7b';
  const numCtx = resolveNumCtx(opts.numCtx);

  const res = await fetch(`${url}/api/generate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      stream: false,
      ...(format ? { format } : {}),
      ...(opts.think !== undefined ? { think: opts.think } : {}),
      options: { temperature: opts.temperature ?? 0.2, num_ctx: numCtx },
    }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(
      `Ollama request failed: ${res.status} ${res.statusText}. ${txt}`.trim()
    );
  }

  const json = (await res.json()) as {
    response?: string;
    error?: string;
    prompt_eval_count?: number;
    eval_count?: number;
  };
  if (json.error) throw new Error(`Ollama error: ${json.error}`);
  if (!json.response) throw new Error('Ollama returned empty response');
  if (
    json.prompt_eval_count !== undefined &&
    json.prompt_eval_count >= promptTokenLimit(numCtx)
  ) {
    // Ollama does not report truncation in the response; this count is the sign.
    console.warn(
      `Ollama probably cut the prompt: ${json.prompt_eval_count} prompt tokens ` +
        `reached the limit for num_ctx ${numCtx}. Shorten the prompt or raise num_ctx.`
    );
  }
  return {
    response: json.response,
    promptTokens: json.prompt_eval_count,
    outputTokens: json.eval_count,
  };
}

function classifyError(err: unknown): AttemptInfo['errorKind'] {
  if (err instanceof ZodError) return 'schema';
  if (err instanceof SyntaxError) return 'parse';
  return undefined;
}

type GenerateJsonArgs<TSchema extends ZodTypeAny> = {
  schema: TSchema;
  prompt: string;
  // Add additional strictness instructions if needed (e.g. "top-level must be array").
  strictJsonInstruction?: string;
  maxRetries?: number;
  llmOptions?: Omit<OllamaGenerateOptions, 'maxRetries'>;
  /** Measurement hook, called after every attempt that got a model response. */
  onAttempt?: (info: AttemptInfo) => void;
  /**
   * Send the schema as Ollama `format` (default true). false = prompt-only,
   * only useful to measure the difference.
   */
  structuredOutput?: boolean;
};

export async function generateJsonWithOllama<TSchema extends ZodTypeAny>(
  args: GenerateJsonArgs<TSchema>
): Promise<import('zod').infer<TSchema>> {
  const maxRetries = args.maxRetries ?? 2;
  const format =
    args.structuredOutput === false ? undefined : schemaToFormat(args.schema);

  const strict =
    args.strictJsonInstruction ??
    'Return ONLY valid JSON. Do not include markdown fences. Do not include any extra text.';

  let lastError: unknown = null;

  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    const prompt =
      attempt === 0
        ? `${args.prompt}\n\n${strict}`
        : `${args.prompt}\n\nThe previous output was invalid or did not match the expected JSON shape.\nError: ${String(
            lastError ?? 'unknown error'
          )}\n\n${strict}\n\nNow output corrected JSON only.`;

    const startedAt = performance.now();
    const call = await callOllama(prompt, args.llmOptions ?? {}, format);
    const durationMs = performance.now() - startedAt;
    const raw = call.response;

    // console.log('RAW OLLAMA OUTPUT');
    // console.log(raw);

    let ok = false;
    let value: import('zod').infer<TSchema> | undefined;
    let error: unknown;
    try {
      value = validateWithSchema(
        args.schema,
        raw
      ) as import('zod').infer<TSchema>;
      ok = true;
    } catch (err) {
      error = err;
    }

    // Called outside the try so a throwing callback is never treated as a
    // validation error (which would trigger a retry).
    if (args.onAttempt) {
      args.onAttempt({
        attempt,
        ok,
        errorKind: ok ? undefined : classifyError(error),
        errorMessage: ok
          ? undefined
          : error instanceof Error
            ? error.message
            : String(error),
        durationMs,
        promptTokens: call.promptTokens,
        outputTokens: call.outputTokens,
        raw,
      });
    }

    if (ok) {
      return value as import('zod').infer<TSchema>;
    }
    lastError = error;
    if (attempt === maxRetries) {
      throw error;
    }
  }

  // Unreachable (loop either returns or throws)
  throw lastError ?? new Error('Failed to generate JSON');
}

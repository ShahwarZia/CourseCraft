import type { ZodTypeAny } from 'zod';
import { validateWithSchema } from '../llmOutputValidation';

type OllamaGenerateOptions = {
  model?: string;
  url?: string;
  temperature?: number;
  maxRetries?: number;
};

async function callOllama(
  prompt: string,
  opts: OllamaGenerateOptions
): Promise<string> {
  const url = opts.url ?? process.env.OLLAMA_URL ?? 'http://localhost:11434';
  const model = opts.model ?? process.env.OLLAMA_MODEL ?? 'llama3.2:1b';

  const res = await fetch(`${url}/api/generate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({
      model,
      prompt,
      stream: false,
      options: { temperature: opts.temperature ?? 0.2 },
    }),
  });

  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(
      `Ollama request failed: ${res.status} ${res.statusText}. ${txt}`.trim()
    );
  }

  const json = (await res.json()) as { response?: string; error?: string };
  if (json.error) throw new Error(`Ollama error: ${json.error}`);
  if (!json.response) throw new Error('Ollama returned empty response');
  return json.response;
}

type GenerateJsonArgs<TSchema extends ZodTypeAny> = {
  schema: TSchema;
  prompt: string;
  // Add additional strictness instructions if needed (e.g. "top-level must be array").
  strictJsonInstruction?: string;
  maxRetries?: number;
  llmOptions?: Omit<OllamaGenerateOptions, 'maxRetries'>;
};

export async function generateJsonWithOllama<TSchema extends ZodTypeAny>(
  args: GenerateJsonArgs<TSchema>
): Promise<import('zod').infer<TSchema>> {
  const maxRetries = args.maxRetries ?? 2;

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

    const raw = await callOllama(prompt, args.llmOptions ?? {});

    // console.log('RAW OLLAMA OUTPUT');
    // console.log(raw);

    try {
      return validateWithSchema(
        args.schema,
        raw
      ) as import('zod').infer<TSchema>;
    } catch (err) {
      lastError = err;
      if (attempt === maxRetries) {
        throw err;
      }
    }
  }

  // Unreachable (loop either returns or throws)
  throw lastError ?? new Error('Failed to generate JSON');
}

import { z } from 'zod';

/**
 * Parses a JSON value produced by an LLM and validates it against a Zod schema.
 * This expects the LLM to return either:
 * - a JSON string (already the JSON)
 * - or an object that is already parsed
 */
export function parseJsonIfNeeded(value: unknown): unknown {
  if (typeof value === 'string') {
    // Some models wrap JSON in ```json ... ```; strip common fences.
    const trimmed = value.trim().replace(/^```json/i, '').replace(/^```/i, '').replace(/```$/i, '').trim();
    return JSON.parse(trimmed);
  }
  return value;
}

export function validateWithSchema<TSchema extends z.ZodTypeAny>(
  schema: TSchema,
  llmValue: unknown,
): z.infer<TSchema> {
  const parsed = parseJsonIfNeeded(llmValue);
  return schema.parse(parsed);
}


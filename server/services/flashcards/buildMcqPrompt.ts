// server/services/flashcards/buildMcqPrompt.ts

import { z } from 'zod';
import { McqSchema } from './schemas';

// The JSON shape described in the prompt is generated from McqSchema, the same
// schema that validates the model's answer, so the two cannot drift apart again.
// io: 'input' describes what the model has to send.
const { $schema: _draft, ...mcqJsonSchema } = z.toJSONSchema(McqSchema, {
  io: 'input',
});

export const MCQ_JSON_SCHEMA_TEXT = JSON.stringify(mcqJsonSchema, null, 2);

export const MCQ_STRICT_JSON_INSTRUCTION =
  'Return ONLY A SINGLE JSON Object containing a question, options, and correctAnswer. Do not wrap in markdown.';

export function buildMcqPrompt(context: string) {
  return `
You are creating study flashcards.

Use ONLY the provided chapter.

Generate ONE multiple-choice question.

Requirements:
- Question must test understanding.
- Create exactly 4 options.
- Only one option may be correct.
- Do not use information outside the chapter.
- Keep wording concise.

Return valid JSON matching this JSON Schema:

${MCQ_JSON_SCHEMA_TEXT}

"options" holds the four answers under the keys A, B, C and D. "correctAnswer" is the key of the correct option.

CHAPTER:

${context}
`;
}

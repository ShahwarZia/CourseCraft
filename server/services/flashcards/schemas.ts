// server/services/flashcards/schemas.ts

import { z } from 'zod';

const OPTION_KEYS = ['A', 'B', 'C', 'D'] as const;

// Content checks that JSON Schema (Ollama `format`) cannot enforce. A failure
// is a ZodError, so generateJsonWithOllama retries with this message.
const answerText = z.string().trim().min(1, 'must not be empty');

export const McqSchema = z
  .object({
    question: answerText,

    options: z.object({
      A: answerText,
      B: answerText,
      C: answerText,
      D: answerText,
    }),

    correctAnswer: z.enum(OPTION_KEYS),
  })
  .superRefine((mcq, ctx) => {
    const normalized = OPTION_KEYS.map((key) =>
      mcq.options[key].toLowerCase().replace(/\s+/g, ' ')
    );
    if (new Set(normalized).size !== OPTION_KEYS.length) {
      ctx.addIssue({
        code: 'custom',
        path: ['options'],
        message: 'options A, B, C and D must be four different answers',
      });
    }
  });

export type Mcq = z.infer<typeof McqSchema>;

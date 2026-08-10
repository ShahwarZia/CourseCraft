// server/services/flashcards/schemas.ts

import { z } from 'zod';

export const McqSchema = z.object({
  question: z.string(),

  options: z.object({
    A: z.string(),
    B: z.string(),
    C: z.string(),
    D: z.string(),
  }),

  correctAnswer: z.enum(['A', 'B', 'C', 'D']),
});

export type Mcq = z.infer<typeof McqSchema>;

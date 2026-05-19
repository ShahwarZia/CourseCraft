import { z } from 'zod';
import { randomUUID } from 'node:crypto';

export const ConceptTypeSchema = z.enum([
  'definition',
  'theorem',
  'equation',
  'explanation',
  'example',
  'procedure',
]);

export type ConceptType = z.infer<typeof ConceptTypeSchema>;

// The "Concept" is the atomic learning object that can be practiced in many ways.
export const ConceptSchema = z.object({
  id: z.string().default(() => randomUUID()),
  type: ConceptTypeSchema,
  title: z.string().min(1),
  statement: z.string().min(1),
  explanation: z.string().optional(),
  examples: z.array(z.string()).optional(),
  prerequisites: z.array(z.string()).optional(),
});

export type Concept = z.infer<typeof ConceptSchema>;

export const ExerciseKindSchema = z.enum([
  'mcq',
  'fill_blank',
  'short_answer',
  'true_false',
]);

export type ExerciseKind = z.infer<typeof ExerciseKindSchema>;

// The "ExerciseSpec" is the reusable object you can render in the Duolingo-style UI.
export const ExerciseSpecSchema = z.object({
  id: z.string().default(() => randomUUID()),
  conceptId: z.string(),
  kind: ExerciseKindSchema,
  prompt: z.string().min(1),
  // For MCQ-style exercises
  choices: z.array(z.string()).optional(),
  // For fill_blank/short_answer/true_false
  answer: z.union([z.string(), z.boolean()]),
  explanation: z.string().optional(),
  difficulty: z.enum(['easy', 'medium', 'hard']).optional().default('easy'),
});

export type ExerciseSpec = z.infer<typeof ExerciseSpecSchema>;

export const LessonStepSchema = ExerciseSpecSchema.extend({
  // A stable ordering key for the step within a lesson.
  stepIndex: z.number().int().nonnegative(),
});

export type LessonStep = z.infer<typeof LessonStepSchema>;

export const LessonSchema = z.object({
  id: z.string().default(() => randomUUID()),
  chapterIndex: z.number().int().nonnegative(),
  steps: z.array(LessonStepSchema).min(1),
});

export type Lesson = z.infer<typeof LessonSchema>;

// -----------------------
// Concept -> Exercise kinds mapping
// -----------------------

export function recommendedExerciseKindsForConceptType(type: ConceptType): ExerciseKind[] {
  // Keep this mapping simple for now; later you can add heuristics using `statement`.
  switch (type) {
    case 'definition':
      return ['mcq', 'fill_blank', 'short_answer'];
    case 'theorem':
      return ['true_false', 'mcq', 'short_answer'];
    case 'equation':
      return ['fill_blank', 'mcq', 'short_answer'];
    case 'explanation':
      return ['short_answer', 'mcq'];
    case 'example':
      return ['mcq', 'fill_blank'];
    case 'procedure':
      return ['short_answer', 'fill_blank'];
    default:
      return ['mcq', 'short_answer'];
  }
}


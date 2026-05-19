import { z } from 'zod';
import {
  type Concept,
  type ExerciseSpec,
  ExerciseKindSchema,
  type ExerciseKind,
  ExerciseSpecSchema,
  recommendedExerciseKindsForConceptType,
} from '../learningSchemas';
import { generateJsonWithOllama } from '../llm/ollamaAdapter';

type GenerateExercisesArgs = {
  concept: Concept;
  maxExercises?: number;
};

const ExerciseArraySchema = z.array(ExerciseSpecSchema).max(10);

function kindListToPrompt(kinds: ExerciseKind[]) {
  return kinds.join(', ');
}

export async function generateExercisesForConcept(args: GenerateExercisesArgs): Promise<ExerciseSpec[]> {
  const maxExercises = args.maxExercises ?? 3;
  const kinds = recommendedExerciseKindsForConceptType(args.concept.type).slice(0, 3);

  const prompt = [
    `You are generating Duolingo-style practice exercises.`,
    `Create up to ${maxExercises} exercises for the following concept.`,
    `Concept id: ${args.concept.id}`,
    `type: ${args.concept.type}`,
    `title: ${args.concept.title}`,
    `statement: ${args.concept.statement}`,
    `explanation: ${args.concept.explanation ?? ''}`.trim(),
    ``,
    `Use only these exercise kinds where possible: ${kindListToPrompt(kinds)}.`,
    ``,
    `Rules:`,
    `- Output a JSON array of ExerciseSpec objects with fields:`,
    `  conceptId, kind, prompt, (choices when MCQ), answer, explanation (optional), difficulty (optional).`,
    `- For conceptId: use EXACTLY "${args.concept.id}".`,
    `- For kind="mcq": include 4 choices and ensure answer is the correct choice string.`,
    `- For kind="true_false": answer must be a boolean.`,
    `- For kind="fill_blank": prompt should contain blanks like "___" and answer should be the missing text.`,
    `- Output JSON only (no markdown).`,
  ].join('\n');

  const exercises = await generateJsonWithOllama({
    schema: ExerciseArraySchema,
    prompt,
    maxRetries: 2,
    strictJsonInstruction:
      'Return ONLY JSON array. Do not wrap in markdown. Do not include any other keys.',
  });

  return exercises;
}


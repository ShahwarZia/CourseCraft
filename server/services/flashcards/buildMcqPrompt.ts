// server/services/flashcards/buildMcqPrompt.ts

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

Return valid JSON matching:

{
  "question": string,
  "options": string[],
  "correctAnswerIndex": number
}

CHAPTER:

${context}
`;
}

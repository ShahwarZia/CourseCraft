// server/services/flashcards/generateMcq.ts

import { buildChapterContext } from '../rag/contextBuilder';
import { buildMcqPrompt, MCQ_STRICT_JSON_INSTRUCTION } from './buildMcqPrompt';
import { McqSchema } from './schemas';
import { getChapter } from '../rag/chapterRetriever';
import { generateJsonWithOllama } from '~~/server/lib/llm/ollamaAdapter';

export async function generateMcq(
  event: any,
  bookId: string,
  chapterIndex: number
) {
  const chapter = await getChapter(bookId, chapterIndex, event);

  const context = buildChapterContext(chapter);

  const prompt = buildMcqPrompt(context);

  return await generateJsonWithOllama({
    prompt,
    schema: McqSchema,
    maxRetries: 2,
    strictJsonInstruction: MCQ_STRICT_JSON_INSTRUCTION,
  });
}

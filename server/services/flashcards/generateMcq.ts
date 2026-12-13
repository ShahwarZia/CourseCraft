// server/services/flashcards/generateMcq.ts

import { buildChapterContext } from '../rag/contextBuilder';
import { buildMcqPrompt, MCQ_STRICT_JSON_INSTRUCTION } from './buildMcqPrompt';
import { McqSchema } from './schemas';
import { splitIntoPassages } from './passages';
import { getChapter } from '../rag/chapterRetriever';
import { generateJsonWithOllama } from '~~/server/lib/llm/ollamaAdapter';

export async function generateMcq(
  event: any,
  bookId: string,
  chapterIndex: number
) {
  const chapter = await getChapter(bookId, chapterIndex, event);

  // TEMPORARY until concepts exist (see passages.ts): one question per click
  // from one random passage of the chapter, because a whole chapter does not
  // fit the context window on CPU. Later: one concept + the chapter summary.
  const passages = splitIntoPassages(chapter.text ?? '');
  if (passages.length === 0) {
    throw new Error(`Chapter ${chapterIndex} has no text`);
  }
  const passage = passages[Math.floor(Math.random() * passages.length)]!;

  const context = buildChapterContext({ title: chapter.title, text: passage });

  const prompt = buildMcqPrompt(context);

  return await generateJsonWithOllama({
    prompt,
    schema: McqSchema,
    maxRetries: 2,
    strictJsonInstruction: MCQ_STRICT_JSON_INSTRUCTION,
  });
}

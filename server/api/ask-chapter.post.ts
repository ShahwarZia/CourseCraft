// server/api/ask-chapter.post.ts

import { getChapter } from '../services/rag/chapterRetriever';
import { buildPrompt } from '../services/rag/promptBuilder';
import { askOllama } from '../services/rag/llmClient';
import { buildChapterContext } from '../services/rag/contextBuilder';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  const { bookId, chapterIndex, question } = body;

  const chapter = await getChapter(bookId, chapterIndex, event);

  const context = buildChapterContext(chapter);

  const prompt = buildPrompt(context, question);

  const answer = await askOllama(prompt);

  return {
    answer,
  };
});

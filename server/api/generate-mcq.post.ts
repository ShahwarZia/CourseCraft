// server/api/generate-mcq.post.ts

import { generateMcq } from '../services/flashcards/generateMcq';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  const { bookId, chapterIndex } = body;

  const mcq = await generateMcq(event, bookId, chapterIndex);

  return mcq;
});

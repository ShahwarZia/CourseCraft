// server/api/generate-mcq.post.ts

import { ZodError } from 'zod';
import { generateMcq } from '../services/flashcards/generateMcq';

export default defineEventHandler(async (event) => {
  const body = await readBody(event);

  const { bookId, chapterIndex } = body;

  try {
    return await generateMcq(event, bookId, chapterIndex);
  } catch (err) {
    // All attempts returned unusable JSON (parse or schema error). Log the
    // details on the server, give the client a readable 502 instead of a 500.
    if (err instanceof ZodError || err instanceof SyntaxError) {
      console.error('MCQ generation failed after all attempts:', err);
      throw createError({
        statusCode: 502,
        statusMessage: 'Could not generate a valid question. Please try again.',
      });
    }
    throw err;
  }
});

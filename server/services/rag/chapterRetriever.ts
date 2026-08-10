// server/services/rag/chapterRetriever.ts
import type { H3Event } from 'h3';
import { serverSupabaseClient } from '#supabase/server';

export async function getChapter(
  bookId: string,
  chapterIndex: number,
  event: H3Event
) {
  // const { data, error } = await client.storage.from('books').list('', {
  //   limit: 100,
  // });
  // console.log(data);

  const client = await serverSupabaseClient(event);

  const user = await client.auth.getUser();

  const path = `${user.data.user?.email}/artifacts/${bookId}/chapters/chapter_${chapterIndex}.json`;

  const { data, error } = await client.storage.from('books').download(path);

  if (error) {
    console.error('Download failed:', error);
    throw error;
  }

  const text = await data.text();

  return JSON.parse(text);
}

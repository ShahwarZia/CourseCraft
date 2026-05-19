import type { SupabaseClient } from '@supabase/supabase-js';

function bufferFromString(s: string): Buffer {
  return Buffer.from(s, 'utf8');
}

export async function uploadJsonToStorage(
  client: SupabaseClient,
  bucket: string,
  path: string,
  data: unknown
) {
  const body = bufferFromString(JSON.stringify(data, null, 2));
  const { error } = await client.storage.from(bucket).upload(path, body, {
    contentType: 'application/json',
    upsert: true,
  });

  if (error) throw error;
}

export async function downloadJsonFromStorage<T = unknown>(
  client: SupabaseClient,
  bucket: string,
  path: string
): Promise<T | null> {
  const { data, error } = await client.storage.from(bucket).download(path);
  if (error) return null;

  // Supabase returns a Blob-like object in Node runtime.
  const arrayBuffer = await data.arrayBuffer();
  const text = Buffer.from(arrayBuffer).toString('utf8');
  return JSON.parse(text) as T;
}

// server/services/rag/llmClient.ts

export async function askOllama(prompt: string) {
  const res = await fetch('http://localhost:11434/api/generate', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: 'qwen2:7b',
      prompt,
      temperature: 0.2,
      stream: false,
    }),
  });

  const data = await res.json();
  return data.response;
}

// server/services/flashcards/passages.ts

// TEMPORARY stand-in for concepts. The planned flow is book -> chapters ->
// concepts -> questions: each question is built from one concept plus a chapter
// summary. Concept extraction does not exist yet, so for now a passage of the
// chapter plays the role of a concept-sized input.
//
// Why bounded input at all: the test book's chapters have 15,000 to 53,000
// characters (about 5,500 to 19,000 tokens). Ollama keeps only num_ctx / 2
// prompt tokens, and on a CPU reading 19,000 tokens takes minutes. 6,000
// characters stay around 2,000 to 3,000 tokens, under the limit of num_ctx
// 8192 (4,098 tokens) together with the instructions.
export const MCQ_PASSAGE_MAX_CHARS = 6000;

/** Where to cut a line that alone is longer than maxChars. */
function cutPoint(line: string, maxChars: number): number {
  const window = line.slice(0, maxChars);
  const sentenceEnd = window.lastIndexOf('. ');
  if (sentenceEnd > maxChars / 2) return sentenceEnd + 1;
  const space = window.lastIndexOf(' ');
  if (space > maxChars / 2) return space;
  return maxChars;
}

/**
 * Splits chapter text into passages of at most maxChars characters, keeping
 * whole lines together where possible.
 */
export function splitIntoPassages(
  text: string,
  maxChars = MCQ_PASSAGE_MAX_CHARS
): string[] {
  if (!Number.isInteger(maxChars) || maxChars < 1) {
    throw new Error(`maxChars must be a positive integer, got ${maxChars}`);
  }

  const passages: string[] = [];
  let current = '';
  const flush = () => {
    const trimmed = current.trim();
    if (trimmed) passages.push(trimmed);
    current = '';
  };

  for (const line of text.replace(/\r/g, '').split('\n')) {
    let rest = line;
    // Each cut removes at least maxChars / 2 characters, so this bound is never reached early.
    const maxCuts =
      Math.ceil(line.length / Math.max(1, Math.floor(maxChars / 2))) + 1;
    for (let cut = 0; rest.length > maxChars && cut < maxCuts; cut++) {
      flush();
      const at = cutPoint(rest, maxChars);
      current = rest.slice(0, at);
      flush();
      rest = rest.slice(at);
    }

    if (current && current.length + 1 + rest.length > maxChars) flush();
    current = current ? `${current}\n${rest}` : rest;
  }
  flush();

  return passages;
}

/** Evenly spread, deterministic passage indices (used by the measurement script). */
export function spreadIndices(total: number, wanted: number): number[] {
  if (total <= 0 || wanted <= 0) return [];
  if (wanted === 1) return [Math.floor((total - 1) / 2)];
  const picked = new Set<number>();
  for (let k = 0; k < Math.min(wanted, total); k++) {
    picked.add(Math.round((k * (total - 1)) / (Math.min(wanted, total) - 1)));
  }
  return [...picked].sort((a, b) => a - b);
}

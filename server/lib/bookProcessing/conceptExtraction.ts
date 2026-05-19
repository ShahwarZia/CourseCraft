import { z } from 'zod';
import { ConceptSchema, type Concept } from '../learningSchemas';
import { generateJsonWithOllama } from '../llm/ollamaAdapter';

type ExtractConceptsArgs = {
  chapterIndex: number;
  chapterTitle: string;
  chapterText: string;
  maxConcepts?: number;
};

const ConceptsArraySchema = z.array(ConceptSchema).max(25);

function chunkTextByChars(text: string, chunkChars: number) {
  const clean = text.replace(/\r/g, '');
  const chunks: string[] = [];
  for (let i = 0; i < clean.length; i += chunkChars) {
    chunks.push(clean.slice(i, i + chunkChars));
  }
  return chunks;
}

export async function extractConceptsForChapter(args: ExtractConceptsArgs): Promise<Concept[]> {
  const maxConcepts = args.maxConcepts ?? 12;

  // Keep chunks small enough for local models.
  const chunks = chunkTextByChars(args.chapterText, 8000);

  const all: Concept[] = [];

  for (const [i, chunk] of chunks.entries()) {
    const prompt = [
      `Extract key learning concepts from the following chapter chunk.`,
      `Chapter ${args.chapterIndex + 1}: ${args.chapterTitle}`,
      ``,
      `Return a JSON array where each item is a concept with:`,
      `- type: one of [definition,theorem,equation,explanation,example,procedure]`,
      `- title: short name`,
      `- statement: the core statement (definition/theorem/etc)`,
      `- explanation (optional)`,
      `- examples (optional array of strings)`,
      `- prerequisites (optional array of strings)`,
      ``,
      `Constraints:`,
      `- Extract up to ${maxConcepts} concepts total across this chunk.`,
      `- Prefer concise and unambiguous statements.`,
      `- Output JSON only.`,
      ``,
      `CHUNK_INDEX: ${i}`,
      `---CHUNK START---`,
      chunk,
      `---CHUNK END---`,
    ].join('\n');

    const concepts = await generateJsonWithOllama({
      schema: ConceptsArraySchema,
      prompt,
      maxRetries: 2,
      strictJsonInstruction:
        'Return ONLY JSON array. Do not wrap in markdown. Do not include any other keys.',
    });

    all.push(...concepts);
    if (all.length >= maxConcepts) break;
  }

  // Very simple dedupe by (type + title + statement). Good enough for v1.
  const dedupKey = (c: Concept) => `${c.type}|${c.title}|${c.statement}`;
  const unique = new Map<string, Concept>();
  for (const c of all) {
    unique.set(dedupKey(c), c);
  }

  return Array.from(unique.values()).slice(0, maxConcepts);
}


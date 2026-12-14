// scripts/measure-mcq.ts
//
// Baseline measurement of MCQ generation through the app's own code
// (prompt, schema, retry loop). Runs outside Nuxt:
//
//   pnpm measure:mcq [pdfPath] [--models a,b,c] [--limit N] [--passages N]
//                    [--num-ctx N] [--no-format] [--think true|false] [--label name]
//
// --num-ctx, --no-format and --think switch single fixes off or on, so their
// effect can be measured on the same passages. --label names the results file.
//
// One MCQ per passage, like the app (generateMcq picks one passage per click).
// Passages are spread evenly over each chapter, so runs are comparable.
//
// Requests run strictly one after another: the CPU is the bottleneck and
// parallel calls would distort the timings.

import { appendFileSync, mkdirSync, readdirSync, readFileSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import { extractText } from 'unpdf';
import { segmentChapters } from '../server/lib/chapterSegmentation';
import {
  generateJsonWithOllama,
  resolveNumCtx,
  type AttemptInfo,
} from '../server/lib/llm/ollamaAdapter';
import {
  buildMcqPrompt,
  MCQ_STRICT_JSON_INSTRUCTION,
} from '../server/services/flashcards/buildMcqPrompt';
import { McqSchema } from '../server/services/flashcards/schemas';
import { splitIntoPassages, spreadIndices } from '../server/services/flashcards/passages';
import { buildChapterContext } from '../server/services/rag/contextBuilder';

const DEFAULT_MODELS = ['qwen3.5:4b', 'llama3.2:3b', 'granite4.1:3b'];
const BOOKS_DIR = 'data/books';
const RESULTS_DIR = 'data/results';
const MAX_RETRIES = 2;
const DEFAULT_PASSAGES_PER_CHAPTER = 3;

type Chapter = {
  index: number;
  title: string;
  startPage: number;
  endPage: number;
  text: string;
};

type ChapterResult = {
  ok: boolean;
  attempts: AttemptInfo[];
  requestError?: string;
};

function parseCli() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: {
      models: { type: 'string' },
      limit: { type: 'string' },
      passages: { type: 'string' },
      'num-ctx': { type: 'string' },
      'no-format': { type: 'boolean' },
      think: { type: 'string' },
      label: { type: 'string' },
    },
  });

  if (positionals.length > 1) {
    throw new Error(`Expected at most one PDF path, got: ${positionals.join(' ')}`);
  }

  const models = values.models
    ? values.models.split(',').map((m) => m.trim()).filter(Boolean)
    : DEFAULT_MODELS;
  if (models.length === 0) throw new Error('--models is empty');

  let limit: number | undefined;
  if (values.limit !== undefined) {
    limit = Number(values.limit);
    if (!Number.isInteger(limit) || limit < 1) {
      throw new Error(`--limit must be a positive integer, got: ${values.limit}`);
    }
  }

  const passagesPerChapter = values.passages
    ? Number(values.passages)
    : DEFAULT_PASSAGES_PER_CHAPTER;
  if (!Number.isInteger(passagesPerChapter) || passagesPerChapter < 1) {
    throw new Error(`--passages must be a positive integer, got: ${values.passages}`);
  }

  let numCtx: number | undefined;
  if (values['num-ctx'] !== undefined) {
    numCtx = Number(values['num-ctx']);
    if (!Number.isInteger(numCtx) || numCtx < 1) {
      throw new Error(`--num-ctx must be a positive integer, got: ${values['num-ctx']}`);
    }
  }

  let think: boolean | undefined;
  if (values.think !== undefined) {
    if (values.think !== 'true' && values.think !== 'false') {
      throw new Error(`--think must be true or false, got: ${values.think}`);
    }
    think = values.think === 'true';
  }

  const label = values.label ?? 'run';
  if (!/^[A-Za-z0-9_-]+$/.test(label)) {
    throw new Error(`--label may only contain letters, digits, - and _, got: ${label}`);
  }

  return {
    pdfPath: positionals[0] ?? findDefaultPdf(),
    models,
    limit,
    passagesPerChapter,
    numCtx,
    structuredOutput: !values['no-format'],
    think,
    label,
  };
}

function findDefaultPdf(): string {
  const pdfs = readdirSync(BOOKS_DIR).filter((f) => f.toLowerCase().endsWith('.pdf'));
  if (pdfs.length !== 1) {
    throw new Error(
      `Expected exactly one PDF in ${BOOKS_DIR}/, found ${pdfs.length}. Pass a path instead.`
    );
  }
  return join(BOOKS_DIR, pdfs[0]!);
}

async function loadChapters(pdfPath: string): Promise<Chapter[]> {
  const { text: pagesText } = await extractText(new Uint8Array(readFileSync(pdfPath)));
  const boundaries = await segmentChapters(pagesText, {
    minChapters: 2,
    minPagesPerChapter: 1,
  });
  return boundaries.map((b, index) => ({
    index,
    title: b.title,
    startPage: b.startPage,
    endPage: b.endPage,
    text: pagesText.slice(b.startPage, b.endPage + 1).join('\n'),
  }));
}

/** Ollama: an empty prompt only loads (or with keep_alive 0, unloads) the model. */
async function ollamaControl(url: string, body: Record<string, unknown>) {
  const res = await fetch(`${url}/api/generate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ prompt: '', stream: false, ...body }),
  });
  if (!res.ok) {
    const txt = await res.text().catch(() => '');
    throw new Error(`Ollama ${res.status} ${res.statusText}. ${txt}`.trim());
  }
  await res.json();
}

function median(xs: number[]): number {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function pct(n: number, d: number): string {
  return d === 0 ? '-' : `${((n / d) * 100).toFixed(0)}%`;
}

function summarize(results: ChapterResult[]) {
  const n = results.length;
  const seconds = results.map(
    (r) => r.attempts.reduce((sum, a) => sum + a.durationMs, 0) / 1000
  );
  const firstPromptTokens = results
    .map((r) => r.attempts.find((a) => a.attempt === 0)?.promptTokens)
    .filter((t): t is number => typeof t === 'number');
  const finalOk = results.filter((r) => r.ok).length;

  return {
    MCQs: n,
    'first-try ok': pct(results.filter((r) => r.attempts[0]?.ok).length, n),
    'final ok': pct(finalOk, n),
    'avg attempts':
      n === 0 ? '-' : (results.reduce((s, r) => s + r.attempts.length, 0) / n).toFixed(2),
    'final failures': n - finalOk,
    'request errors': results.filter((r) => r.requestError !== undefined).length,
    'median s/MCQ': n === 0 ? '-' : median(seconds).toFixed(1),
    'max s/MCQ': n === 0 ? '-' : Math.max(...seconds).toFixed(1),
    'max promptTokens (attempt 0)':
      firstPromptTokens.length === 0 ? '-' : Math.max(...firstPromptTokens),
  };
}

async function main() {
  const { pdfPath, models, limit, passagesPerChapter, numCtx, structuredOutput, think, label } =
    parseCli();
  const url = process.env.OLLAMA_URL ?? 'http://127.0.0.1:11434';

  console.log(`PDF: ${pdfPath}`);
  console.log(
    `Settings: num_ctx ${numCtx ?? 'adapter default'}, format ${structuredOutput ? 'on' : 'off'}, ` +
      `think ${think ?? 'model default'}, label ${label}`
  );
  const allChapters = await loadChapters(pdfPath);
  console.log(`\nChapters (${allChapters.length}):`);
  console.table(
    allChapters.map((c) => ({
      index: c.index,
      title: c.title,
      pages: `${c.startPage}-${c.endPage}`,
      characters: c.text.length,
      passages: splitIntoPassages(c.text).length,
    }))
  );

  const chapters = limit ? allChapters.slice(0, limit) : allChapters;
  if (limit) console.log(`Pilot run: first ${chapters.length} chapter(s).`);

  // One MCQ per selected passage, the same passages for every model.
  const items = chapters.flatMap((ch) => {
    const passages = splitIntoPassages(ch.text);
    return spreadIndices(passages.length, passagesPerChapter).map((passageIndex) => ({
      ch,
      passageIndex,
      passage: passages[passageIndex]!,
    }));
  });
  console.log(`${items.length} MCQ(s) per model (${passagesPerChapter} passage(s) per chapter).`);

  mkdirSync(RESULTS_DIR, { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const outPath = resolve(RESULTS_DIR, `mcq-${label}-${stamp}.jsonl`);
  const writeLine = (obj: unknown) => appendFileSync(outPath, JSON.stringify(obj) + '\n');

  const summary: Record<string, ReturnType<typeof summarize>> = {};

  for (const model of models) {
    console.log(`\n=== ${model} ===`);
    const results: ChapterResult[] = [];

    try {
      console.log('warm-up (loading model)...');
      // Load with the same num_ctx as the measured requests: a different
      // num_ctx makes Ollama reload the model, and that time would be counted.
      await ollamaControl(url, {
        model,
        options: { num_ctx: resolveNumCtx(numCtx) },
      });

      for (const { ch, passageIndex, passage } of items) {
        const base = {
          model,
          chapterIndex: ch.index,
          title: ch.title,
          chapterChars: ch.text.length,
          passageIndex,
          passageChars: passage.length,
          numCtx: numCtx ?? null,
          format: structuredOutput,
          think: think ?? null,
        };
        const attempts: AttemptInfo[] = [];
        let ok = false;
        let requestError: string | undefined;

        try {
          await generateJsonWithOllama({
            schema: McqSchema,
            prompt: buildMcqPrompt(buildChapterContext({ title: ch.title, text: passage })),
            maxRetries: MAX_RETRIES,
            strictJsonInstruction: MCQ_STRICT_JSON_INSTRUCTION,
            llmOptions: { model, url, numCtx, think },
            structuredOutput,
            onAttempt: (info) => {
              attempts.push(info);
              writeLine({ ...base, ...info });
            },
          });
          ok = true;
        } catch (err) {
          const message = err instanceof Error ? err.message : String(err);
          // A final validation failure means every attempt ran and failed;
          // anything else thrown is a request/HTTP error.
          const validationExhausted =
            attempts.length === MAX_RETRIES + 1 && attempts.every((a) => !a.ok);
          if (!validationExhausted) {
            // Request/HTTP error: no onAttempt call for it, so record it here.
            writeLine({ ...base, ok: false, requestError: message });
            requestError = message;
          }
        }

        results.push({ ok, attempts, requestError });
        const secs = attempts.reduce((s, a) => s + a.durationMs, 0) / 1000;
        console.log(
          `[${model}] ch ${ch.index} "${ch.title}" passage ${passageIndex}: ${ok ? 'ok' : 'FAIL'}, ` +
            `${attempts.length} attempt(s), ${secs.toFixed(1)} s`
        );
      }
    } finally {
      // Unload so only one model is in RAM during each measurement.
      await ollamaControl(url, { model, keep_alive: 0 }).catch((err) =>
        console.warn(`unload of ${model} failed: ${String(err)}`)
      );
    }

    summary[model] = summarize(results);
  }

  console.log('\nSummary:');
  console.table(summary);
  console.log(`\nResults: ${outPath}`);
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});

# CourseCraft

[![CI](https://github.com/ShahwarZia/CourseCraft/actions/workflows/ci.yml/badge.svg)](https://github.com/ShahwarZia/CourseCraft/actions/workflows/ci.yml)

CourseCraft turns a PDF textbook into practice material. It splits the book into chapters, generates multiple-choice questions (MCQs) per chapter with a local LLM, and answers questions about a chapter. Everything runs on a CPU-only laptop with small Ollama models.

The planned flow is book → chapters → concepts → questions → short lessons per concept. The project is at an early stage: today, a question comes from one passage of a chapter, as a stand-in for concepts.

## Demo

<!-- TODO: GIF of upload → chapters → MCQ -->

A generated MCQ (llama3.2:3b, 45 s on CPU, valid on the first attempt):

```json
{
  "question": "What is the definition of an ω-language?",
  "options": {
    "A": "a subset of Σω",
    "B": "a set of all infinite strings over Σ",
    "C": "a language of finite words over Σ",
    "D": "a set of all finite strings over Σ"
  },
  "correctAnswer": "A"
}
```

## Results: reliable MCQ generation on CPU

MCQ generation with small local models failed every time. I measured it through the app's own code, found three causes, fixed them and measured again.

| Model | Before | After, without `format` | After |
|---|---|---|---|
| llama3.2:3b | 0 of 4 valid, about 2 min each | 67% first try, 100% final, 45 s | **100% first try, 45 s** |
| granite4.1:3b | 0 of 4 valid, about 3 min each | 92% first try, 100% final, 53 s | **100% first try, 53 s** |
| qwen3.5:4b | 0 of 4 (HTTP 400) | not measured | thinking on: 4 of 12, 3 to 5 min. **Thinking off: 100% first try, 64 s** |

Times are medians per MCQ on a laptop with Ollama running on the CPU (AMD Ryzen 5, integrated graphics only). "Before" used whole chapters, one MCQ per chapter. All "after" runs used the same 12 passages (3 per chapter, 4 chapters), so they compare directly.

Causes found:

1. **The prompt was cut.** Ollama keeps only `num_ctx / 2 + 2` prompt tokens. Longer prompts are cut silently (llama, granite: 5,773 → 2,050 tokens, instructions lost) or rejected with HTTP 400 (qwen3.5). The chapters had 16,000 to 53,000 characters.
2. **Prompt and validator disagreed.** The prompt asked for a list of options and an index; the validator expected options A to D and a letter.
3. **Thinking on CPU.** qwen3.5 writes about 2,000 hidden thinking tokens per answer, which takes 3 to 5 minutes. 8 of 12 requests ended in "fetch failed", most likely Node's 5-minute fetch timeout.

## Architecture

```mermaid
flowchart LR
  UI["Nuxt app (Vue 3)"] -->|"upload PDF"| SB[("Supabase: auth, books table, storage")]
  UI -->|"/api/process-book"| API["Nitro server API"]
  API -->|"chapters.json"| SB
  UI -->|"/api/generate-mcq, /api/ask-chapter"| API
  API -->|"/api/generate"| OL["Ollama (local LLM, CPU)"]
```

MCQ pipeline:

```mermaid
flowchart LR
  C["Chapter text"] --> P["Passage (max 6,000 chars)"]
  P --> PR["Prompt with JSON Schema from McqSchema"]
  PR --> O["Ollama: format = McqSchema, num_ctx = 8192"]
  O --> V{"Zod: parse, schema, 4 different options"}
  V -->|ok| Q["MCQ"]
  V -->|"invalid (max 2 retries, with the error)"| PR
```

## Key decisions and trade-offs

- **Measure before fixing.** `pnpm measure:mcq` runs the app's own prompt, schema and retry loop. It records every attempt through an injected `onAttempt` callback, so app behaviour is unchanged. Warm-up, sequential requests and one model in RAM at a time keep CPU timings fair.
- **Bounded input.** One question needs one concept-sized input, not a whole chapter. Until concept extraction exists, a passage of at most 6,000 characters stands in. `num_ctx` is set explicitly (8192, `OLLAMA_NUM_CTX`), and a warning is logged when a prompt reaches the limit.
- **One schema, three uses.** The Zod `McqSchema` produces the JSON Schema in the prompt, the Ollama `format` and the validation, so they cannot drift apart again.
- **Structure from constrained decoding, content rules in code.** Ollama's `format` guarantees fields, types and the A to D answer. Rules JSON Schema cannot express, like four different options, are Zod refinements; a failure triggers a retry with the error message.
- **Valid is not correct.** Schema checks don't catch a question with two true options, which happened in one run. The planned fix is a true statement per concept as the source of truth for each question.
- **Model choice on CPU.** llama3.2:3b is the fastest valid option; qwen3.5:4b only works with thinking off.
- **Readable errors.** If the output is still invalid after the retries, the API returns a 502 with a readable message instead of a stack trace.
- **CI and agent work.** Tests and type check run on every pull request, with actions pinned by commit SHA. `main` accepts changes only through pull requests with green CI. Parts of the work were done by a coding agent (Claude Code) on branches and reviewed before merging.

## Run it

Requirements: Node 26, pnpm 10, [Ollama](https://ollama.com) with a small model (`ollama pull llama3.2:3b`).

```bash
pnpm install --frozen-lockfile
pnpm test
```

App: copy `.env.example` to `.env`, fill in the Supabase values, then `pnpm dev`. The app expects a Supabase project with email sign-in, a `books` table (columns in `app/types/database.types.ts`) and a storage bucket `books`.

Measurement: put a PDF into `data/books/` (gitignored), then:

```bash
pnpm measure:mcq --models llama3.2:3b --label my-run
```

Options: `--passages N`, `--num-ctx N`, `--think true|false`. Results go to `data/results/`.

## Tech stack

Nuxt 4, Vue 3, TypeScript, Nuxt UI, Supabase (auth, Postgres, storage), Ollama, Zod 4, unpdf, Vitest, GitHub Actions.

## Known limitations

- Chapter chat (`/api/ask-chapter`) still sends the whole chapter to a fixed model, without the context limit.
- Question content quality is not measured yet; that needs an evaluation set.
- The CI type check does not cover `scripts/` and `tests/` yet.

## License

All rights reserved. No license is granted to use, copy, modify or distribute this code.

# CourseCraft

Nuxt 4 app (Vue 3, TypeScript) that turns PDF books into practice exercises.
Server code in `server/`, tests in `tests/` (Vitest, Nuxt test environment).

## Commands
- Install: `pnpm install --frozen-lockfile`
- Tests: `pnpm test`
- Dev server: `pnpm dev` (needs `.env` with Supabase keys; not available right now)

## Environment
- Runs in WSL Ubuntu. Ollama runs on Windows at http://127.0.0.1:11434 (WSL mirrored networking). CPU only.
- `OLLAMA_URL` and `OLLAMA_MODEL` configure `server/lib/llm/ollamaAdapter.ts`.
- Local models: qwen3.5:4b, llama3.2:3b, granite4.1:3b.
- `data/` is gitignored: local test PDFs (copyrighted) and measurement results. Never commit anything from it.

## LLM JSON code
- `server/lib/llm/ollamaAdapter.ts`: `generateJsonWithOllama` calls Ollama, validates with Zod, retries with the error message (max 2 retries).
- `server/lib/llmOutputValidation.ts`: strips code fences, JSON.parse, Zod parse.
- MCQ path: `server/api/generate-mcq.post.ts` -> `server/services/flashcards/` (`generateMcq.ts`, `buildMcqPrompt.ts`, `schemas.ts`).
- Known issue: the MCQ prompt describes a different JSON shape than `McqSchema`. Do not fix it unless the task says so; we measure first.

## Rules
- Plan first and wait for approval before editing.
- Edit files with the edit tool, never with shell commands (sed, echo >).
- Do not change app behaviour unless the task asks for it.
- Never change a test just to make it pass; fix the code or explain why.
- One change per commit, conventional messages (feat:, fix:, chore:, test:).
- Loops must have a fixed upper bound.
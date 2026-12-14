// scripts/mcqSummary.ts
//
// Per-model summary for scripts/measure-mcq.ts. Kept in its own module so it
// can be imported by tests without running the measurement.

import type { AttemptInfo } from '../server/lib/llm/ollamaAdapter';

export type ChapterResult = {
  ok: boolean;
  attempts: AttemptInfo[];
  requestError?: string;
};

function median(xs: number[]): number {
  if (xs.length === 0) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid]! : (s[mid - 1]! + s[mid]!) / 2;
}

function pct(n: number, d: number): string {
  return d === 0 ? '-' : `${((n / d) * 100).toFixed(0)}%`;
}

export function summarize(results: ChapterResult[]) {
  const n = results.length;
  // A request error (e.g. "fetch failed") has no or incomplete attempts, so
  // its time and attempt count would distort the stats. It still counts as
  // not ok below.
  const completed = results.filter((r) => r.requestError === undefined);
  const c = completed.length;
  const seconds = completed.map(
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
      c === 0 ? '-' : (completed.reduce((s, r) => s + r.attempts.length, 0) / c).toFixed(2),
    'final failures': n - finalOk,
    'request errors': n - c,
    'median s/MCQ': c === 0 ? '-' : median(seconds).toFixed(1),
    'max s/MCQ': c === 0 ? '-' : Math.max(...seconds).toFixed(1),
    'max promptTokens (attempt 0)':
      firstPromptTokens.length === 0 ? '-' : Math.max(...firstPromptTokens),
  };
}

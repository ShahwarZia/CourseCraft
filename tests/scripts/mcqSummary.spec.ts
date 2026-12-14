import { describe, it, expect } from 'vitest'
import type { AttemptInfo } from '../../server/lib/llm/ollamaAdapter'
import { summarize, type ChapterResult } from '../../scripts/mcqSummary'

function attempt(index: number, ok: boolean, durationMs: number): AttemptInfo {
  return { attempt: index, ok, durationMs, raw: '' }
}

const requestError: ChapterResult = { ok: false, attempts: [], requestError: 'fetch failed' }

describe('summarize (measure-mcq summary)', () => {
  it('excludes a request error from time and attempt stats but counts it as not ok', () => {
    const results: ChapterResult[] = [
      { ok: true, attempts: [attempt(0, true, 2000)] },
      { ok: true, attempts: [attempt(0, false, 3000), attempt(1, true, 3000)] },
      requestError,
    ]

    expect(summarize(results)).toMatchObject({
      MCQs: 3,
      'first-try ok': '33%',
      'final ok': '67%',
      'final failures': 1,
      'request errors': 1,
      'avg attempts': '1.50',
      'median s/MCQ': '4.0',
      'max s/MCQ': '6.0',
    })
  })

  it('shows - for time and attempt stats when every request failed', () => {
    const summary = summarize([requestError, requestError])

    expect(summary).toMatchObject({
      MCQs: 2,
      'final ok': '0%',
      'final failures': 2,
      'request errors': 2,
      'avg attempts': '-',
      'median s/MCQ': '-',
      'max s/MCQ': '-',
    })
  })
})

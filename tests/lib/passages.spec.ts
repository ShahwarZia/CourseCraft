import { describe, it, expect } from 'vitest'
import {
  MCQ_PASSAGE_MAX_CHARS,
  splitIntoPassages,
  spreadIndices,
} from '../../server/services/flashcards/passages'

describe('splitIntoPassages (Fix 0: bounded MCQ input)', () => {
  it('keeps a short text as one passage', () => {
    expect(splitIntoPassages('line one\nline two', 100)).toEqual(['line one\nline two'])
  })

  it('never returns a passage longer than maxChars', () => {
    const text = Array.from({ length: 200 }, (_, i) => `Line ${i} about Büchi automata.`).join('\n')

    const passages = splitIntoPassages(text, 500)

    expect(passages.length).toBeGreaterThan(1)
    for (const p of passages) expect(p.length).toBeLessThanOrEqual(500)
  })

  it('loses no text: passages joined again contain every line', () => {
    const lines = Array.from({ length: 50 }, (_, i) => `L${i}`)

    const passages = splitIntoPassages(lines.join('\n'), 40)

    expect(passages.join('\n').split('\n')).toEqual(lines)
  })

  it('cuts a single overlong line at a sentence end', () => {
    const line = 'First sentence here. '.repeat(20) // 420 chars, no line breaks

    const passages = splitIntoPassages(line, 100)

    for (const p of passages) {
      expect(p.length).toBeLessThanOrEqual(100)
      expect(p.endsWith('.')).toBe(true)
    }
    expect(passages.join(' ').replace(/\s+/g, ' ').trim()).toBe(line.trim())
  })

  it('cuts a line without spaces at maxChars', () => {
    const passages = splitIntoPassages('x'.repeat(250), 100)

    expect(passages.map((p) => p.length)).toEqual([100, 100, 50])
  })

  it('returns nothing for empty or whitespace-only text', () => {
    expect(splitIntoPassages('')).toEqual([])
    expect(splitIntoPassages(' \n\r\n ')).toEqual([])
  })

  it('uses 6,000 characters by default', () => {
    expect(MCQ_PASSAGE_MAX_CHARS).toBe(6000)
    expect(splitIntoPassages('y '.repeat(5000)).length).toBe(2)
  })
})

describe('spreadIndices', () => {
  it('spreads picks over the whole chapter', () => {
    expect(spreadIndices(9, 3)).toEqual([0, 4, 8])
    expect(spreadIndices(3, 3)).toEqual([0, 1, 2])
  })

  it('takes the middle for a single pick and caps at the total', () => {
    expect(spreadIndices(5, 1)).toEqual([2])
    expect(spreadIndices(2, 5)).toEqual([0, 1])
    expect(spreadIndices(0, 3)).toEqual([])
  })
})

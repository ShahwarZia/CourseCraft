import { describe, it, expect } from 'vitest'
import { McqSchema } from '../../server/services/flashcards/schemas'

const valid = {
  question: 'What does a Büchi automaton accept?',
  options: { A: 'Infinite words', B: 'Finite words', C: 'Trees only', D: 'Nothing' },
  correctAnswer: 'A',
}

describe('McqSchema content checks (Fix 2)', () => {
  it('accepts four different, non-empty options', () => {
    expect(McqSchema.parse(valid)).toEqual(valid)
  })

  it('rejects duplicate options, ignoring case and extra spaces', () => {
    const dup = { ...valid, options: { ...valid.options, B: '  infinite   WORDS ' } }

    const result = McqSchema.safeParse(dup)

    expect(result.success).toBe(false)
    expect(result.error?.issues[0]?.message).toContain('four different answers')
  })

  it('rejects an empty question or option', () => {
    expect(McqSchema.safeParse({ ...valid, question: '   ' }).success).toBe(false)
    expect(
      McqSchema.safeParse({ ...valid, options: { ...valid.options, D: '' } }).success
    ).toBe(false)
  })

  it('rejects a correct answer that is not one of the keys', () => {
    expect(McqSchema.safeParse({ ...valid, correctAnswer: 'E' }).success).toBe(false)
    expect(McqSchema.safeParse({ ...valid, correctAnswer: 2 }).success).toBe(false)
  })
})

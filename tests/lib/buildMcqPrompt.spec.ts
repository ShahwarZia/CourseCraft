import { describe, it, expect } from 'vitest'
import {
  buildMcqPrompt,
  MCQ_JSON_SCHEMA_TEXT,
} from '../../server/services/flashcards/buildMcqPrompt'
import { McqSchema } from '../../server/services/flashcards/schemas'

describe('buildMcqPrompt (Fix 1: shape from McqSchema)', () => {
  it('describes exactly the fields that McqSchema validates', () => {
    const described = JSON.parse(MCQ_JSON_SCHEMA_TEXT)

    expect(Object.keys(described.properties).sort()).toEqual(
      Object.keys(McqSchema.shape).sort()
    )
    expect(Object.keys(described.properties.options.properties)).toEqual([
      'A',
      'B',
      'C',
      'D',
    ])
    expect(described.properties.correctAnswer.enum).toEqual([
      'A',
      'B',
      'C',
      'D',
    ])
  })

  it('no longer asks for the old, mismatched shape', () => {
    const prompt = buildMcqPrompt('some chapter')

    expect(prompt).not.toContain('correctAnswerIndex')
    expect(prompt).not.toContain('string[]')
    expect(prompt).toContain(MCQ_JSON_SCHEMA_TEXT)
  })

  it('keeps the chapter text in the prompt', () => {
    const prompt = buildMcqPrompt('CHAPTER TITLE: Büchi automata')

    expect(prompt).toContain('CHAPTER TITLE: Büchi automata')
  })

  it('accepts an answer in the shape the prompt describes', () => {
    const answer = {
      question: 'Which acceptance condition do Büchi automata use?',
      options: { A: 'Infinitely often', B: 'Finitely often', C: 'Never', D: 'Once' },
      correctAnswer: 'A',
    }

    expect(McqSchema.parse(answer)).toEqual(answer)
  })
})

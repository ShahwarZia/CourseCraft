import { describe, it, expect } from 'vitest'
import {
  ConceptSchema,
  LessonSchema,
  ExerciseSpecSchema,
  recommendedExerciseKindsForConceptType,
} from '../../server/lib/learningSchemas'

describe('learningSchemas', () => {
  it('validates Concept and Lesson step structure', () => {
    const concept = ConceptSchema.parse({
      type: 'definition',
      title: 'Pythagorean theorem',
      statement: 'a^2 + b^2 = c^2',
    })

    expect(concept.id).toBeTruthy()

    const step = ExerciseSpecSchema.parse({
      conceptId: concept.id,
      kind: 'mcq',
      prompt: 'What does the theorem state?',
      choices: ['a^2 + b^2 = c^2', 'a + b = c', 'a^2 = b^2 + c^2', 'ab = c^2'],
      answer: 'a^2 + b^2 = c^2',
      explanation: 'It relates side lengths in right triangles.',
      difficulty: 'easy',
    })

    const lesson = LessonSchema.parse({
      chapterIndex: 0,
      steps: [{ ...step, stepIndex: 0 }],
    })

    expect(lesson.id).toBeTruthy()
    expect(lesson.steps[0].stepIndex).toBe(0)
  })

  it('recommends exercise kinds for definitions', () => {
    const kinds = recommendedExerciseKindsForConceptType('definition')
    expect(kinds).toContain('mcq')
    expect(kinds).toContain('fill_blank')
  })
})


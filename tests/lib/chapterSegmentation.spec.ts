import { describe, it, expect, vi } from 'vitest'
import { segmentChapters } from '../../server/lib/chapterSegmentation'

describe('segmentChapters', () => {
  it('segments chapters using heuristic headings', async () => {
    const pagesText = [
      'CHAPTER 1: Intro\nSome content...',
      'More intro content...',
      'CHAPTER 2: Basics\nBasics start...',
      'More basics content...',
    ]

    const chapters = await segmentChapters(pagesText, {
      minChapters: 2,
      minPagesPerChapter: 1,
    })

    expect(chapters.length).toBe(2)
    expect(chapters[0].title.toLowerCase()).toContain('intro')
    expect(chapters[0].startPage).toBe(0)
    expect(chapters[0].endPage).toBe(1)

    expect(chapters[1].title.toLowerCase()).toContain('basics')
    expect(chapters[1].startPage).toBe(2)
    expect(chapters[1].endPage).toBe(3)
  })

  it('keeps a normal 1, 2, 3 sequence', async () => {
    const pagesText = [
      'CHAPTER 1: Intro\nSome content...',
      'CHAPTER 2: Basics\nBasics start...',
      'More basics content...',
      'CHAPTER 3: Advanced\nAdvanced start...',
    ]

    const chapters = await segmentChapters(pagesText, {
      minChapters: 2,
      minPagesPerChapter: 1,
    })

    expect(chapters.map((c) => [c.title, c.startPage, c.endPage])).toEqual([
      ['Intro', 0, 0],
      ['Basics', 1, 2],
      ['Advanced', 3, 3],
    ])
  })

  it('accepts roman numerals in sequence', async () => {
    const pagesText = [
      'CHAPTER I: Intro\nSome content...',
      'CHAPTER II: Basics\nBasics start...',
      'CHAPTER III: Advanced\nAdvanced start...',
    ]

    const chapters = await segmentChapters(pagesText, {
      minChapters: 2,
      minPagesPerChapter: 1,
    })

    expect(chapters.map((c) => c.title)).toEqual(['Intro', 'Basics', 'Advanced'])
  })

  it('creates no chapter for a back-reference to an earlier chapter', async () => {
    const pagesText = [
      'CHAPTER 1: Intro\nSome content...',
      'CHAPTER 2: Basics\nBasics start...',
      'CHAPTER 3: Advanced\nAdvanced start...',
      'Chapter 2; in those implementations, the basics were simpler.',
      'More advanced content...',
    ]

    const chapters = await segmentChapters(pagesText, {
      minChapters: 2,
      minPagesPerChapter: 1,
    })

    expect(chapters.map((c) => [c.title, c.startPage, c.endPage])).toEqual([
      ['Intro', 0, 0],
      ['Basics', 1, 1],
      ['Advanced', 2, 4],
    ])
    expect(chapters.some((c) => c.title.startsWith(';'))).toBe(false)
  })

  it('falls back to llmSegmenter when heuristics are low-confidence', async () => {
    const pagesText = new Array(10).fill(0).map((_, i) => `Page ${i} content with no headings.`)

    const llmSegmenter = vi.fn().mockResolvedValue([
      { title: 'Chapter A', startPage: 0, endPage: 4 },
      { title: 'Chapter B', startPage: 5, endPage: 9 },
    ])

    const chapters = await segmentChapters(pagesText, {
      minChapters: 2,
      minPagesPerChapter: 2,
      llmSegmenter,
    })

    expect(llmSegmenter).toHaveBeenCalledTimes(1)
    expect(chapters.length).toBe(2)
    expect(chapters[0].startPage).toBe(0)
    expect(chapters[1].endPage).toBe(9)
  })
})


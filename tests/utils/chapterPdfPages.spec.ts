import { describe, it, expect } from 'vitest'
import { chapterPdfPages } from '../../app/utils/chapterPdfPages'

describe('chapterPdfPages', () => {
  it('turns 0-based inclusive chapter pages into 1-based PDF pages', () => {
    expect(chapterPdfPages({ startPage: 0, endPage: 15 })).toEqual({ start: 1, end: 16 })
  })

  it('keeps a one-page chapter to one page', () => {
    expect(chapterPdfPages({ startPage: 7, endPage: 7 })).toEqual({ start: 8, end: 8 })
  })
})

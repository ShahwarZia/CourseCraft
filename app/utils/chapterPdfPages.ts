/**
 * PDF page range of a chapter for the viewer.
 *
 * Chapter pages are 0-based and inclusive (process-book slices the page
 * texts with endPage + 1); PDF.js pages are 1-based. Returns the 1-based,
 * inclusive range.
 */
export function chapterPdfPages(chapter: { startPage: number; endPage: number }): {
  start: number;
  end: number;
} {
  return { start: chapter.startPage + 1, end: chapter.endPage + 1 };
}

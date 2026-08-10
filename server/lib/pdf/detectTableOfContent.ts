import { ExtractedPage } from './extractPages';

export function detectTocPages(pages: ExtractedPage[]): ExtractedPage[] {
  const tocPages: ExtractedPage[] = [];

  let tocStarted = false;

  for (const page of pages) {
    const text = page.text.toLowerCase();

    let score = 0;

    // Strong indicators
    if (text.includes('table of contents')) score += 10;
    if (text.includes('contents')) score += 8;

    // Dot leaders
    const dotLeaders = (text.match(/\.{2,}/g) || []).length;

    score += dotLeaders * 2;

    // Lines ending in page numbers
    const numberedLines = (text.match(/\b\d+\b/g) || []).length;

    score += Math.min(numberedLines, 10);

    // Chapter mentions
    const chapterCount = (text.match(/chapter/gi) || []).length;

    score += chapterCount * 2;

    const isToc = score >= 15;

    if (isToc) {
      tocStarted = true;
      tocPages.push(page);
      continue;
    }

    // Stop once ToC ends
    if (tocStarted) {
      break;
    }
  }

  return tocPages;
}

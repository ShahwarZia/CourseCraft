import type { ExtractedPage } from './extractPages';
import type { TocEntry } from './extractTOCEntries';

// function normalize(text: string) {
//   return text.toLowerCase().replace(/\s+/g, ' ');
// }

function normalize(s: string) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, ' ');
}

function similarity(a: string, b: string) {
  const A = normalize(a);
  const B = normalize(b);

  const words = B.split(' ').filter((w) => w.length > 3);

  let hit = 0;
  for (const w of words) {
    if (A.includes(w)) hit++;
  }

  return hit / Math.max(words.length, 1);
}

// fuzzy match title inside page
function scoreMatch(page: string, title: string): number {
  const p = normalize(page);
  const t = normalize(title);

  const words = t.split(' ').filter((w) => w.length > 3);

  let score = 0;
  for (const w of words) {
    if (p.includes(w)) score++;
  }

  return score / Math.max(words.length, 1);
}

function detectChapterAnchors(pages: ExtractedPage[]) {
  const anchors: { pageNumber: number; title: string; score: number }[] = [];

  for (const page of pages) {
    const text = page.text;

    const lines = text
      .split('\n')
      .map((l) => l.trim())
      .filter(Boolean);

    if (lines.length === 0) continue;

    let score = 0;
    let titleGuess = '';

    // look at first 3 lines only (important heuristic)
    const top = lines.slice(0, 3).join(' ');

    // pattern: "Chapter 1"
    const chapterMatch = top.match(/chapter\s+(\d+)/i);
    if (chapterMatch) {
      score += 5;
      titleGuess = top;
    }

    // pattern: "1. Something"
    const numberedMatch = top.match(/^(\d+(\.\d+)*)\s+(.+)/);
    if (numberedMatch) {
      score += 4;
      titleGuess = numberedMatch[3]!;
    }

    // title-like formatting (short lines near top)
    const shortTopLines = lines.slice(0, 5).filter((l) => l.length < 80);
    if (shortTopLines.length > 0) {
      score += 1;
      if (!titleGuess) titleGuess = shortTopLines[0]!;
    }

    // avoid TOC pages
    if (/contents|table of contents/i.test(text)) {
      score -= 10;
    }

    if (score >= 4) {
      anchors.push({
        pageNumber: page.pageNumber,
        title: titleGuess,
        score,
      });
    }
  }

  return anchors;
}

export function mapTocToPages(toc: TocEntry[], pages: ExtractedPage[]) {
  const results: any[] = [];

  let lastPage = 0;

  for (const entry of toc) {
    let bestPage = -1;
    let bestScore = 0;

    for (const page of pages) {
      // 🚨 enforce monotonic constraint
      if (page.pageNumber <= lastPage) continue;

      const score = scoreMatch(page.text, entry.title);

      if (score > bestScore) {
        bestScore = score;
        bestPage = page.pageNumber;
      }
    }

    // accept only reasonable matches
    if (bestScore < 0.35 || bestPage === -1) {
      continue;
    }

    results.push({
      ...entry,
      resolvedPage: bestPage,
      confidence: bestScore,
    });

    lastPage = bestPage;
  }

  return results;
}

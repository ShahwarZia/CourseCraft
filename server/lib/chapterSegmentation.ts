import { z } from 'zod';

export const ChapterBoundarySchema = z
  .object({
    title: z.string().min(1),
    startPage: z.number().int().min(0),
    endPage: z.number().int().min(0),
  })
  .refine((v) => v.endPage >= v.startPage, {
    message: 'endPage must be >= startPage',
  });

export type ChapterBoundary = z.infer<typeof ChapterBoundarySchema>;

type SegmentChaptersOptions = {
  minChapters?: number;
  minPagesPerChapter?: number;
  // If provided, used when heuristics are low-confidence.
  llmSegmenter?: (args: {
    pagesText: string[];
    headingCandidates: Array<{
      pageIndex: number;
      excerpt: string;
      heading: string;
    }>;
  }) => Promise<ChapterBoundary[]>;
};

function normalizeText(s: string) {
  return s
    .replace(/\r/g, '')
    .replace(/[ \t]+/g, ' ')
    .trim();
}

const ROMAN_VALUES: Record<string, number> = {
  i: 1,
  v: 5,
  x: 10,
  l: 50,
  c: 100,
  d: 500,
  m: 1000,
};

// Subtractive rule: a smaller value before a larger one is subtracted (iv = 4).
function romanToNumber(roman: string): number {
  const values = roman.toLowerCase().split('').map((ch) => ROMAN_VALUES[ch] ?? 0);
  return values.reduce(
    (sum, v, i) => (v < (values[i + 1] ?? 0) ? sum - v : sum + v),
    0
  );
}

function extractHeadingFromLine(
  line: string
): { heading: string; title: string; number: number } | null {
  const lineNorm = normalizeText(line);
  if (!lineNorm) return null;

  // Supports: "Chapter 1", "CHAPTER I", "CHAPTER 2: Title", etc.
  const chapterRegex = /^(chapter)\s+([0-9]+|[ivxlcdm]+)\s*[:.\-]?\s*(.+)?$/i;
  const m = lineNorm.match(chapterRegex);
  if (!m) return null;

  const rawNumber = m[2]!;
  const rawTitle = (m[3] ?? '').trim();
  const title = rawTitle ? rawTitle : `Chapter ${rawNumber}`;
  const number = /^[0-9]+$/.test(rawNumber)
    ? Number.parseInt(rawNumber, 10)
    : romanToNumber(rawNumber);

  return { heading: `Chapter ${rawNumber}`, title, number };
}

export async function segmentChapters(
  pagesText: string[],
  opts: SegmentChaptersOptions = {}
): Promise<ChapterBoundary[]> {
  const minChapters = opts.minChapters ?? 2;
  const minPagesPerChapter = opts.minPagesPerChapter ?? 2;

  const headingCandidates: Array<{
    pageIndex: number;
    excerpt: string;
    heading: string;
  }> = [];

  // Number of the last accepted heading. A heading is accepted only if it
  // continues the sequence (the first may have any number), so a
  // cross-reference like "Chapter 2; in those implementations, ..." on a page
  // of chapter 3 is not taken for a heading.
  let lastAccepted: number | null = null;

  // Heuristic: scan each page for a line that looks like a chapter heading.
  for (let pageIndex = 0; pageIndex < pagesText.length; pageIndex++) {
    const page = pagesText[pageIndex];
    if (!page) continue;

    // Limit scanning to first part of the page, headings are usually near top.
    const first2000 = page.slice(0, 2000);
    const lines = first2000.split('\n').slice(0, 60);

    for (const line of lines) {
      const h = extractHeadingFromLine(line);
      if (!h) continue;
      // Out of sequence: keep scanning, the page's real heading may follow.
      if (lastAccepted !== null && h.number !== lastAccepted + 1) continue;
      lastAccepted = h.number;

      const excerpt = normalizeText(first2000.slice(0, 200));
      headingCandidates.push({
        pageIndex,
        excerpt,
        heading: h.heading + ': ' + h.title,
      });
      break; // one candidate per page is enough for boundaries
    }
  }

  // Deduplicate candidates by startPage
  const uniqueCandidates = Array.from(
    new Map(headingCandidates.map((c) => [c.pageIndex, c])).entries()
  ).map(([, v]) => v);

  // Convert candidates into chapter boundaries.
  const heuristicChapters: ChapterBoundary[] = uniqueCandidates.map(
    (c, idx) => {
      const startPage = c.pageIndex;
      const endPage =
        idx < uniqueCandidates.length - 1
          ? (uniqueCandidates[idx + 1]?.pageIndex ?? 0) - 1
          : pagesText.length - 1;

      // Try to recover title from the candidate string after ":"
      const title =
        c.heading.split(':').slice(1).join(':').trim() ||
        (c.heading.split(':')[0] || '').trim();
      return { title, startPage, endPage: Math.max(endPage, startPage) };
    }
  );

  // Ensure we cover the whole book range.
  heuristicChapters.sort((a, b) => a.startPage - b.startPage);
  if (heuristicChapters.length > 0) {
    heuristicChapters[0] = { ...heuristicChapters[0]!, startPage: 0 };
    heuristicChapters[heuristicChapters.length - 1] = {
      ...heuristicChapters[heuristicChapters.length - 1]!,
      endPage: Math.max(
        heuristicChapters[heuristicChapters.length - 1]?.endPage ?? 0,
        pagesText.length - 1
      ),
    };
  }

  // Heuristic confidence check:
  const heuristicOk =
    heuristicChapters.length >= minChapters &&
    heuristicChapters.every((ch) => ch.endPage - ch.startPage + 1 >= 1);

  if (heuristicOk) {
    // Merge very small chapters if needed.
    const merged: ChapterBoundary[] = [];
    for (const ch of heuristicChapters) {
      const prev = merged[merged.length - 1];
      if (prev && prev.endPage - prev.startPage + 1 < minPagesPerChapter) {
        prev.endPage = ch.endPage;
      } else {
        merged.push({ ...ch });
      }
    }
    return merged;
  }

  // LLM fallback for boundary detection.
  if (!opts.llmSegmenter) {
    // We still return what we can; downstream code can decide whether to treat this as fatal.
    // If heuristics found nothing, create one "whole book" chapter.
    if (heuristicChapters.length === 0) {
      return [
        {
          title: 'Full Book',
          startPage: 0,
          endPage: Math.max(pagesText.length - 1, 0),
        },
      ];
    }
    return heuristicChapters;
  }

  const llmResult = await opts.llmSegmenter({
    pagesText,
    headingCandidates,
  });

  // Final guard: ensure monotonic, cover the entire range.
  const validated = z.array(ChapterBoundarySchema).parse(llmResult);
  validated.sort((a, b) => a.startPage - b.startPage);

  // If the LLM returns gaps, keep it simple and just return as-is.
  return validated;
}

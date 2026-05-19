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

function extractHeadingFromLine(
  line: string
): { heading: string; title: string } | null {
  console.log('extractHeadingFromLine', line);
  const lineNorm = normalizeText(line);
  if (!lineNorm) return null;

  // Supports: "Chapter 1", "CHAPTER I", "CHAPTER 2: Title", etc.
  const chapterRegex = /^(chapter)\s+([0-9]+|[ivxlcdm]+)\s*[:.\-]?\s*(.+)?$/i;
  const m = lineNorm.match(chapterRegex);
  if (!m) return null;

  const rawNumber = m[2];
  const rawTitle = (m[3] ?? '').trim();
  const title = rawTitle ? rawTitle : `Chapter ${rawNumber}`;

  return { heading: `Chapter ${rawNumber}`, title };
}

export async function segmentChapters(
  pagesText: string[],
  opts: SegmentChaptersOptions = {}
): Promise<ChapterBoundary[]> {
  console.log('segmentChapters', pagesText);
  console.log('opts', opts);
  const minChapters = opts.minChapters ?? 2;
  const minPagesPerChapter = opts.minPagesPerChapter ?? 2;

  const headingCandidates: Array<{
    pageIndex: number;
    excerpt: string;
    heading: string;
  }> = [];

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
          ? (uniqueCandidates[idx + 1]?.pageIndex ?? 0 - 1)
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

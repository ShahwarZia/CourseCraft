import type { ExtractedPage } from './extractPages';

export type TocEntry = {
  title: string;
  page: number;
  level: number;
};

function extractLevel(title: string): number {
  const match = title.match(/^(\d+(\.\d+)*)/);
  if (!match) return 99;
  return match[1]!.split('.').length;
}

function cleanTitle(raw: string): string {
  return raw
    .replace(/\.+/g, ' ')
    .replace(/\s{2,}/g, ' ')
    .replace(/\d+\s*$/, '')
    .trim();
}

export function extractTocEntries(pages: ExtractedPage[]): TocEntry[] {
  const entries: TocEntry[] = [];

  for (const page of pages) {
    const text = page.text;

    // 🔥 KEY FIX: regex over full page, not line-based parsing
    // Matches:
    // "1 Title .... 3"
    // "1.1 Title 3"
    // "1 Title 3"
    const matches = text.matchAll(/(\d+(?:\.\d+)*)\s+(.{3,}?)\s+(\d{1,4})\b/g);

    for (const match of matches) {
      const fullNumber = match[1]!; // 1, 1.1, etc.
      const rawTitle = match[2]; // messy title text
      const pageNum = Number(match[3]);

      const title = cleanTitle(`${fullNumber} ${rawTitle}`);

      if (!title || title.length < 2) continue;

      entries.push({
        title,
        page: pageNum,
        level: extractLevel(fullNumber),
      });
    }
  }

  // remove duplicates (very common in OCR)
  const seen = new Set<string>();
  const unique: TocEntry[] = [];

  for (const e of entries) {
    const key = `${e.title}-${e.page}`;
    if (seen.has(key)) continue;
    seen.add(key);
    unique.push(e);
  }

  return unique;
}

import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';

export type ExtractedPage = {
  pageNumber: number;
  text: string;
};

export async function extractPdfPages(
  arrayBuffer: ArrayBuffer,
  maxPages?: number
): Promise<ExtractedPage[]> {
  const pdf = await pdfjsLib.getDocument({
    data: arrayBuffer,
    useWorkerFetch: false,
    useSystemFonts: true,
  }).promise;

  const totalPages = maxPages ? Math.min(maxPages, pdf.numPages) : pdf.numPages;

  const pages: ExtractedPage[] = [];

  for (let pageNum = 1; pageNum <= totalPages; pageNum++) {
    const page = await pdf.getPage(pageNum);

    const textContent = await page.getTextContent();

    const text = textContent.items
      .map((item: any) => item.str)
      .join(' ')
      .replace(/\s+/g, ' ')
      .trim();

    pages.push({
      pageNumber: pageNum,
      text,
    });
  }

  return pages;
}

import type { Database } from '#build/types/supabase-database';
import { serverSupabaseClient } from '#supabase/server';
import { extractText } from 'unpdf';
import { z } from 'zod';
import * as pdfjsLib from 'pdfjs-dist/legacy/build/pdf.mjs';
import {
  uploadJsonToStorage,
  downloadJsonFromStorage,
} from '../lib/storageJson';
import {
  segmentChapters,
  ChapterBoundarySchema,
} from '../lib/chapterSegmentation';
import { generateJsonWithOllama } from '../lib/llm/ollamaAdapter';
// import { extractPdfPages } from '../lib/pdf/extractPages';
// import { detectTocPages } from '../lib/pdf/detectTableOfContent';
// import { mapTocToPages } from '../lib/pdf/detectPageOffset';
// import { extractTocEntries } from '../lib/pdf/extractTOCEntries';
// import { extractConceptsForChapter } from '../lib/bookProcessing/conceptExtraction';
// import { generateExercisesForConcept } from '../lib/bookProcessing/exerciseGeneration';
// import {
//   ConceptSchema,
//   LessonSchema,
//   type Lesson,
// } from '../lib/learningSchemas';
// import { randomUUID } from 'node:crypto';

export default defineEventHandler(async (event) => {
  const { bookId } = await readBody(event);
  const client = await serverSupabaseClient<Database>(event);

  // 1. Fetch the book record to get the storage_path
  const { data: book, error: fetchError } = await client
    .from('books')
    .select('*')
    .eq('id', bookId)
    .single();

  // validate that the book object exists and has a storage_path
  if (fetchError || !book?.storage_path) {
    throw createError({
      statusCode: 404,
      statusMessage: 'Book not found',
      message: fetchError?.message || 'No storage path for book',
    });
  }

  try {
    // 2. Download the file from Supabase Storage
    const { data: fileData, error: downloadError } = await client.storage
      .from('books')
      .download(book.storage_path);

    if (downloadError) throw downloadError;

    // 3. Convert the downloaded Blob to an ArrayBuffer for pdfjs
    const arrayBuffer0 = await fileData.arrayBuffer();
    const arrayBuffer = await fileData.arrayBuffer();

    console.log(
      `Downloaded file for book ID ${bookId}, size: ${arrayBuffer0.byteLength} bytes`
    );
    // const extractedPages = await extractPdfPages(arrayBuffer0);
    // const toCPages = detectTocPages(extractedPages);
    // const ToCEntries = extractTocEntries(toCPages);
    // const toCPagesMap = mapTocToPages(ToCEntries, extractedPages);
    // const offset = detectPageOffset(extractedPages, ToCEntries);

    // // Log the detected toCPagesMaps for debugging
    // console.log(
    //   `Detected ${toCPagesMap.length} ToC page mappings for book ID ${bookId}:`
    // );
    // toCPagesMap.forEach((map, index) => {
    //   console.log(
    //     `Mapping ${index + 1}: Page=${map.resolvedPage}, Title="${map.title}", Confidence=${map.confidence.toFixed(2)}, EntryPage=${map.page}, Level=${map.level}`
    //   );
    // });

    // // log toc entries for debugging
    // console.log(
    //   `Detected ${ToCEntries.length} ToC entries for book ID ${bookId}:`
    // );
    // ToCEntries.forEach((entry, index) => {
    //   console.log(
    //     `Entry ${index + 1}: Title="${entry.title}", Page=${entry.page}, Level=${entry.level}`
    //   );
    // });

    const pdf: pdfjsLib.PDFDocumentProxy = await pdfjsLib.getDocument({
      data: arrayBuffer0,
      useWorkerFetch: false,
      useSystemFonts: true,
    }).promise;

    // pdf.getData
    console.log(`PDF loaded, number of pages: ${pdf.numPages}`);

    // 4. Extract the text
    const { text: pagesText } = await extractText(arrayBuffer);

    // console.log(
    //   `Extracted text from PDF, total length: ${pagesText.join('\n').length} characters`
    // );

    const fullText = pagesText.join('\r\r\r');

    const storagePrefix =
      typeof book.storage_path === 'string'
        ? book.storage_path.split('/').slice(0, -1).join('/')
        : 'anonymous';

    const artifactBase = `${storagePrefix}/artifacts/${bookId}`;
    const chaptersDir = `${artifactBase}/chapters`;
    // const conceptsDir = `${artifactBase}/learning_objects`;
    // const lessonsDir = `${artifactBase}/lessons`;

    async function updateBookStatus(status: string) {
      const { data: updatedRows, error: updateError } = await client
        .from('books')
        .update({ status })
        .eq('id', bookId)
        .select('status');

      if (updateError)
        return { ok: false as const, error: updateError.message };

      if (!updatedRows || updatedRows.length === 0) {
        return {
          ok: false as const,
          error:
            'Status update affected 0 rows. This is often caused by RLS/update policies (or the row not matching the filter).',
        };
      }

      const updatedStatus = updatedRows[0]?.status;
      return { ok: true as const, updatedStatus };
    }

    // 5) Update the book status to 'extracted' (pipeline step 1)
    const extractedRes = await updateBookStatus('extracted');

    if (!extractedRes.ok) {
      return { success: false, error: extractedRes.error };
    }

    // 6) Chapters stage (deterministic heuristics + LLM fallback)
    const chaptersJsonPath = `${chaptersDir}/chapters.json`;
    let chapters = await downloadJsonFromStorage<
      { title: string; startPage: number; endPage: number }[]
    >(client, 'books', chaptersJsonPath);

    if (!chapters) {
      const llmSegmenter = async (args: {
        pagesText: string[];
        headingCandidates: Array<{
          pageIndex: number;
          excerpt: string;
          heading: string;
        }>;
      }) => {
        const schema = z.array(ChapterBoundarySchema);
        const prompt = [
          'You are helping segment a textbook-like book into chapters.',
          'Use the page excerpts with headings below.',
          'Return chapter boundaries that cover the full page range.',
          'Output JSON array only with objects: {title,startPage,endPage}',
          '',
          `PAGE_COUNT: ${args.pagesText.length}`,
          '',
          'HEADING_CANDIDATES:',
          JSON.stringify(args.headingCandidates.slice(0, 30), null, 2),
          '',
          'If you cannot identify chapters reliably, create coarse boundaries that split the book into 3-8 chapters of reasonable size.',
        ].join('\n');

        return generateJsonWithOllama({
          schema,
          prompt,
          maxRetries: 2,
          strictJsonInstruction:
            'Return ONLY JSON array of chapter boundaries with valid integer startPage/endPage. Do not wrap in markdown.',
        });
      };

      chapters = await segmentChapters(pagesText, {
        minChapters: 2,
        minPagesPerChapter: 1,
        llmSegmenter,
      });

      await uploadJsonToStorage(client, 'books', chaptersJsonPath, chapters);
    }

    // Upload per-chapter artifacts (chapter text blocks)
    await Promise.all(
      chapters.map(async (ch, chapterIndex) => {
        const chapterText = pagesText
          .slice(ch.startPage, ch.endPage + 1)
          .join('\n');
        const chapterPath = `${chaptersDir}/chapter_${chapterIndex}.json`;
        await uploadJsonToStorage(client, 'books', chapterPath, {
          chapterIndex,
          title: ch.title,
          startPage: ch.startPage,
          endPage: ch.endPage,
          text: chapterText,
        });
      })
    );

    const chaptersRes = await updateBookStatus('chapters_created');
    if (!chaptersRes.ok) {
      return { success: false, error: chaptersRes.error };
    }

    // // 7) Concepts stage
    // const conceptsPath = `${conceptsDir}/concepts.json`;
    // type ConceptsStorage = {
    //   chapterCount: number;
    //   chapters: Array<{ title: string; startPage: number; endPage: number }>;
    //   conceptsByChapter: unknown[][];
    // };

    // let conceptsStorage = await downloadJsonFromStorage<ConceptsStorage>(
    //   client,
    //   'books',
    //   conceptsPath
    // );

    // if (!conceptsStorage) {
    //   const conceptsByChapter: unknown[][] = [];

    //   for (
    //     let chapterIndex = 0;
    //     chapterIndex < chapters.length;
    //     chapterIndex++
    //   ) {
    //     const ch = chapters[chapterIndex]!;
    //     const chapterText = pagesText
    //       .slice(ch.startPage, ch.endPage + 1)
    //       .join('\n');

    //     const concepts = await extractConceptsForChapter({
    //       chapterIndex,
    //       chapterTitle: ch.title,
    //       chapterText,
    //     });

    //     // Serialize as raw objects (validated already by schema inside extractConceptsForChapter)
    //     conceptsByChapter.push(concepts);
    //   }

    //   conceptsStorage = {
    //     chapterCount: chapters.length,
    //     chapters,
    //     conceptsByChapter,
    //   };

    //   await uploadJsonToStorage(client, 'books', conceptsPath, conceptsStorage);
    // }

    // const conceptsRes = await updateBookStatus('concepts_created');
    // if (!conceptsRes.ok) {
    //   return { success: false, error: conceptsRes.error };
    // }

    // // 8) Lessons stage (generate exercise steps)
    // const lessons = [] as Lesson[];
    // for (let chapterIndex = 0; chapterIndex < chapters.length; chapterIndex++) {
    //   const ch = chapters[chapterIndex]!;
    //   const lessonPath = `${lessonsDir}/lesson_${chapterIndex}.json`;

    //   const existingLesson = await downloadJsonFromStorage<Lesson>(
    //     client,
    //     'books',
    //     lessonPath
    //   );
    //   if (existingLesson) {
    //     lessons.push(existingLesson);
    //     continue;
    //   }

    //   const rawConcepts =
    //     conceptsStorage!.conceptsByChapter[chapterIndex] ?? [];
    //   const validatedConcepts = ConceptSchema.array().parse(rawConcepts);

    //   const allExercises = [] as any[];
    //   for (const concept of validatedConcepts) {
    //     const exercises = await generateExercisesForConcept({
    //       concept,
    //       maxExercises: 3,
    //     });
    //     allExercises.push(...exercises);
    //   }

    //   // Convert exercises into ordered lesson steps
    //   const steps = allExercises.map((ex, stepIndex) => ({
    //     ...ex,
    //     stepIndex,
    //   }));

    //   const lesson = LessonSchema.parse({
    //     id: randomUUID(),
    //     chapterIndex,
    //     steps,
    //   });

    //   await uploadJsonToStorage(client, 'books', lessonPath, lesson);
    //   lessons.push(lesson);
    // }

    // const lessonsRes = await updateBookStatus('lessons_created');
    // if (!lessonsRes.ok) {
    //   return { success: false, error: lessonsRes.error };
    // }

    return {
      success: true,
      preview: fullText.substring(0, 500),
      fullLength: fullText.length,
      updatedStatus: chaptersRes.updatedStatus,
      chapterCount: chapters.length,
      // pdf,
    };
  } catch (error: any) {
    return { success: false, error: error.message };
  }
});

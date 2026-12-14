<template>
  <div class="flex flex-col gap-6 w-full p-6 2xl:px-28">
    <!-- self-center: a stretched flex item would scale the canvas up. -->
    <canvas
      v-for="page in renderedPages"
      :key="page"
      :ref="(el) => registerCanvas(el, page)"
      class="shadow-lg rounded bg-accented self-center h-auto max-w-full"
    />
  </div>
</template>

<script setup lang="ts">
import * as pdfjsLib from 'pdfjs-dist';

const props = defineProps<{
  pdfUrl: string;
  startPage: number;
  endPage: number;
}>();

const canvases = new Map<number, HTMLCanvasElement>();
let pdfDoc: pdfjsLib.PDFDocumentProxy | null = null;

const renderedPages = computed(() => {
  const pages = [];

  for (let i = props.startPage; i <= props.endPage; i++) {
    pages.push(i);
  }

  return pages;
});

function registerCanvas(
  el: Element | ComponentPublicInstance | null,
  pageNumber: number
) {
  if (!el) return;

  canvases.set(pageNumber, el as HTMLCanvasElement);
}

async function renderPdf() {
  pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url
  ).toString();
  const loadingTask = pdfjsLib.getDocument({ url: props.pdfUrl });

  const pdf = await loadingTask.promise;
  if (!pdf.numPages || pdf.numPages <= 0) return;

  for (let pageNum = props.startPage; pageNum <= props.endPage; pageNum++) {
    if (pageNum == 0) pageNum = 1;
    const page = await pdf.getPage(pageNum);

    const viewport = page.getViewport({
      scale: 1.5,
    });

    const canvas = canvases.get(pageNum);

    if (!canvas) continue;

    const context = canvas.getContext('2d');

    if (!context) continue;

    canvas.width = viewport.width;
    canvas.height = viewport.height;

    await page.render({
      canvasContext: context,
      canvas,
      viewport,
    }).promise;
  }
}

watch(
  () => [props.pdfUrl, props.startPage, props.endPage],
  async () => {
    if (!props.pdfUrl) return;

    // reset old state
    canvases.clear();
    pdfDoc = null;

    await nextTick();

    pdfjsLib.GlobalWorkerOptions.workerSrc = new URL(
      'pdfjs-dist/build/pdf.worker.min.mjs',
      import.meta.url
    ).toString();

    const loadingTask = pdfjsLib.getDocument({ url: props.pdfUrl });
    pdfDoc = await loadingTask.promise;

    await renderPdf();
  },
  { immediate: true }
);
</script>

import * as pdfjsLib from 'pdfjs-dist';
import pdfWorker from 'pdfjs-dist/build/pdf.worker.mjs?url';

export default defineNuxtPlugin(() => {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker;
});

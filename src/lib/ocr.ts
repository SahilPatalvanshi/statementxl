import { createScheduler, createWorker, OEM, PSM, type Scheduler, type Worker } from 'tesseract.js';
import type { PDFDocumentProxy } from 'pdfjs-dist';
import type { RawItem } from '../engine/types';

/**
 * OCR for scanned statements: Tesseract compiled to WebAssembly, running in Web Workers
 * inside this tab. Engine and model are served from our own origin (public/ocr).
 */

const BASE = `${import.meta.env.BASE_URL}ocr/`;
/** Render scale (PDF points -> pixels) and Tesseract page-segmentation mode. Tuned by the accuracy page. */
export const ocrConfig = { scale: 3, psm: PSM.SPARSE_TEXT as PSM };

let scheduler: Scheduler | null = null;
let workers: Worker[] = [];

export type Progress = (done: number, total: number, stage: 'loading' | 'reading') => void;

async function getScheduler(n: number, onProgress?: Progress): Promise<Scheduler> {
  if (scheduler && workers.length >= n) return scheduler;
  scheduler ??= createScheduler();
  onProgress?.(0, 1, 'loading');
  const add = Array.from({ length: n - workers.length }, async () => {
    const w = await createWorker('eng', OEM.LSTM_ONLY, {
      workerPath: `${BASE}worker.min.js`,
      corePath: BASE,
      langPath: BASE.replace(/\/$/, ''),
      gzip: true,
      workerBlobURL: false,
      cacheMethod: 'write', // model is cached in IndexedDB after the first load
    });
    await w.setParameters({
      tessedit_pageseg_mode: ocrConfig.psm,
      preserve_interword_spaces: '1',
      user_defined_dpi: String(Math.round(72 * ocrConfig.scale)),
    });
    scheduler!.addWorker(w);
    workers.push(w);
  });
  await Promise.all(add);
  return scheduler;
}

/** Fix characters OCR commonly confuses inside numbers and dates. */
export function fixDigits(s: string): string {
  const core = s.replace(/[₹,.\-/()]/g, '');
  if (core.length < 2) return s;
  const digits = (core.match(/\d/g) ?? []).length;
  if (digits / core.length < 0.6) return s;
  // only touch tokens that are number-like apart from a few look-alikes
  if (/[a-np-zA-NP-RT-Z]/.test(core.replace(/[OoIlSBZ]/g, '')) && !/^(cr|dr)$/i.test(core)) return s;
  return s
    .replace(/[Oo]/g, '0')
    .replace(/[Il|]/g, '1')
    .replace(/S/g, '5')
    .replace(/B/g, '8')
    .replace(/Z/g, '2')
    .replace(/(\d),(\d{2})$/, '$1.$2'); // "1,234,56" -> "1,234.56"
}

interface Box { x0: number; y0: number; x1: number; y1: number }
interface OcrWord { text: string; bbox: Box; confidence: number }
interface OcrLine { bbox: Box; baseline?: Box & { has_baseline?: boolean }; words: OcrWord[] }
interface OcrBlock { paragraphs: { lines: OcrLine[] }[] }

async function renderPage(doc: PDFDocumentProxy, pageNo: number): Promise<HTMLCanvasElement> {
  const page = await doc.getPage(pageNo);
  const viewport = page.getViewport({ scale: ocrConfig.scale });
  const canvas = document.createElement('canvas');
  canvas.width = Math.ceil(viewport.width);
  canvas.height = Math.ceil(viewport.height);
  const ctx = canvas.getContext('2d', { willReadFrequently: false })!;
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  // intent 'print' renders without requestAnimationFrame, so OCR keeps going in a background tab
  await page.render({ canvas, canvasContext: ctx, viewport, intent: 'print' }).promise;
  page.cleanup();
  normaliseForOcr(canvas);
  return canvas;
}

/**
 * Tesseract reads dark text on a light background only. Statement headers are often
 * white text on a coloured bar, so: greyscale every pixel and invert dark tiles.
 */
export function normaliseForOcr(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext('2d')!;
  const { width: W, height: H } = canvas;
  const img = ctx.getImageData(0, 0, W, H);
  const d = img.data;
  const grey = new Uint8ClampedArray(W * H);
  for (let i = 0, j = 0; j < grey.length; i += 4, j++) grey[j] = (d[i] * 299 + d[i + 1] * 587 + d[i + 2] * 114) / 1000;
  const T = 24; // tile size in px
  for (let ty = 0; ty < H; ty += T) {
    for (let tx = 0; tx < W; tx += T) {
      const y1 = Math.min(H, ty + T);
      const x1 = Math.min(W, tx + T);
      let sum = 0;
      for (let y = ty; y < y1; y++) for (let x = tx; x < x1; x++) sum += grey[y * W + x];
      if (sum / ((y1 - ty) * (x1 - tx)) < 110) {
        for (let y = ty; y < y1; y++) for (let x = tx; x < x1; x++) grey[y * W + x] = 255 - grey[y * W + x];
      }
    }
  }
  for (let i = 0, j = 0; j < grey.length; i += 4, j++) d[i] = d[i + 1] = d[i + 2] = grey[j];
  ctx.putImageData(img, 0, 0);
}

/**
 * OCR often loses the decimal point: "1,05,947.91" comes back as "1,05,947" + "91".
 * Re-join a 2-digit fragment that sits right after a number on the same line.
 */
export function mergeSplitNumbers(items: RawItem[]): RawItem[] {
  const out: RawItem[] = [];
  const sorted = [...items].sort((a, b) => a.page - b.page || a.y - b.y || a.x - b.x);
  for (const it of sorted) {
    const prev = out[out.length - 1];
    if (
      prev && prev.page === it.page && Math.abs(prev.y - it.y) < it.h * 0.5 &&
      it.x - (prev.x + prev.w) < it.h * 1.2 && it.x >= prev.x + prev.w - 1 &&
      /^\d{1,3}(,\d{2,3})*$/.test(prev.str) && /^[.,]?\d{2}(\s*(cr|dr)\.?)?$/i.test(it.str)
    ) {
      prev.str = `${prev.str}.${it.str.replace(/^[.,]/, '')}`;
      prev.w = it.x + it.w - prev.x;
      continue;
    }
    out.push({ ...it });
  }
  return out;
}

/** Test hook: lets the accuracy page simulate a poor scan before OCR. */
let preprocess: ((c: HTMLCanvasElement) => Promise<HTMLCanvasElement> | HTMLCanvasElement) | null = null;
export function setOcrPreprocess(fn: typeof preprocess) {
  preprocess = fn;
}

export async function ocrPages(doc: PDFDocumentProxy, pages: number[], onProgress?: Progress): Promise<RawItem[]> {
  const cores = Math.max(1, Math.min((navigator.hardwareConcurrency || 4) - 1, 4));
  const sched = await getScheduler(Math.min(cores, pages.length), onProgress);
  let done = 0;
  onProgress?.(0, pages.length, 'reading');
  const perPage = await Promise.all(
    pages.map(async (p) => {
      let canvas = await renderPage(doc, p);
      if (preprocess) canvas = await preprocess(canvas);
      const res = await sched.addJob('recognize', canvas, {}, { blocks: true, text: false, hocr: false, tsv: false });
      canvas.width = canvas.height = 0; // free memory early
      done++;
      onProgress?.(done, pages.length, 'reading');
      const items: RawItem[] = [];
      for (const b of (res.data.blocks ?? []) as OcrBlock[]) {
        for (const para of b.paragraphs) {
          for (const line of para.lines) {
            const S = ocrConfig.scale;
            const lh = (line.bbox.y1 - line.bbox.y0) / S;
            const bl = line.baseline;
            const useBl = bl && bl.has_baseline !== false && bl.x1 > bl.x0;
            for (const w of line.words) {
              // baseline under this word (same reference the PDF text layer uses)
              const cx = (w.bbox.x0 + w.bbox.x1) / 2;
              const y = useBl ? (bl.y0 + ((bl.y1 - bl.y0) * (cx - bl.x0)) / (bl.x1 - bl.x0)) / S : w.bbox.y1 / S;
              // drop table-border strokes and stray quotes OCR reads as characters
              const text = fixDigits(w.text.replace(/[|“”‘’"`¦]/g, '').replace(/^[_—–]+|[_—–]+$/g, '').trim());
              if (!text || (w.confidence < 20 && !/\d/.test(text))) continue;
              items.push({
                str: text,
                x: w.bbox.x0 / ocrConfig.scale,
                y,
                w: (w.bbox.x1 - w.bbox.x0) / ocrConfig.scale,
                h: Math.max(4, lh * 0.85),
                page: p,
              });
            }
          }
        }
      }
      return mergeSplitNumbers(items);
    }),
  );
  const all = perPage.flat();
  if (import.meta.env.DEV) (globalThis as { __lastOcr?: RawItem[] }).__lastOcr = all;
  return all;
}

/** Change OCR settings (test page). Restarts workers so the new mode applies. */
export async function configureOcr(c: Partial<typeof ocrConfig>) {
  Object.assign(ocrConfig, c);
  await releaseOcr();
}

/** Free the OCR workers (≈100 MB of memory) when the user is done. */
export async function releaseOcr() {
  const ws = workers;
  workers = [];
  scheduler = null;
  await Promise.all(ws.map((w) => w.terminate()));
}

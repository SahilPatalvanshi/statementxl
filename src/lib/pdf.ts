import * as pdfjs from 'pdfjs-dist';
import workerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';
import { parseStatement } from '../engine/parser';
import type { ParseResult } from '../engine/types';
import type { Progress } from './ocr';

// Start the worker as soon as this module loads, so conversion still works if the
// network drops afterwards (the "switch off Wi-Fi" promise on the page).
pdfjs.GlobalWorkerOptions.workerPort = new Worker(workerUrl, { type: 'module' });

export class NeedPassword extends Error {
  wrong: boolean;
  constructor(wrong: boolean) {
    super(wrong ? 'wrong-password' : 'need-password');
    this.wrong = wrong;
  }
}

export interface ConvertOptions {
  password?: string;
  forceOcr?: boolean;
  onOcrProgress?: Progress;
  onOcrStart?: (pages: number) => void;
}

/** Everything happens in this tab: the file is read into memory and never sent anywhere. */
export async function convertPdf(file: File | Blob, opts: ConvertOptions = {}): Promise<ParseResult> {
  const data = new Uint8Array(await file.arrayBuffer());
  const base = `${import.meta.env.BASE_URL}pdfjs/`;
  const task = pdfjs.getDocument({
    data,
    password: opts.password,
    verbosity: 0,
    wasmUrl: `${base}wasm/`,
    standardFontDataUrl: `${base}standard_fonts/`,
    cMapUrl: `${base}cmaps/`,
    iccUrl: `${base}iccs/`,
    disableWorkerRendering: true,
  });
  try {
    const doc = await task.promise;
    return await parseStatement(doc, {
      forceOcr: opts.forceOcr,
      ocr: async (pages) => {
        opts.onOcrStart?.(pages.length);
        const { ocrPages } = await import('./ocr'); // ~10 MB engine, loaded only for scans
        return ocrPages(doc, pages, opts.onOcrProgress);
      },
    });
  } catch (e) {
    const err = e as { name?: string; code?: number };
    if (err?.name === 'PasswordException') throw new NeedPassword(err.code === 2);
    throw e;
  } finally {
    await task.destroy();
  }
}

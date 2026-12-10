// Copies the OCR engine (Tesseract WebAssembly + English model) and pdf.js assets
// (image decoders, standard fonts, cmaps) into public/, so everything is served from
// our own site: no CDN, nothing leaves the user's browser.
import { cpSync, mkdirSync } from 'node:fs';

const out = 'public/ocr';
mkdirSync(out, { recursive: true });
cpSync('node_modules/tesseract.js/dist/worker.min.js', `${out}/worker.min.js`);
for (const v of ['lstm', 'simd-lstm', 'relaxedsimd-lstm']) {
  cpSync(`node_modules/tesseract.js-core/tesseract-core-${v}.wasm.js`, `${out}/tesseract-core-${v}.wasm.js`);
}
// LSTM-only "best_int" model: 2.9 MB, more accurate than "fast", much smaller than legacy+LSTM.
cpSync('node_modules/@tesseract.js-data/eng/4.0.0_best_int/eng.traineddata.gz', `${out}/eng.traineddata.gz`);

// pdf.js: JPX/JBIG2 decoders (common in scanned PDFs), base-14 fonts, CJK cmaps.
for (const d of ['wasm', 'standard_fonts', 'cmaps', 'iccs']) cpSync(`node_modules/pdfjs-dist/${d}`, `public/pdfjs/${d}`, { recursive: true });
console.log('OCR + pdf.js assets copied');

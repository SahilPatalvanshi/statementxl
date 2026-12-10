import { readFileSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { extractItems, buildLines } from '../src/engine/layout';
const doc = await getDocument({ data: new Uint8Array(readFileSync(process.argv[2])), verbosity: 0 }).promise;
const lines = buildLines(await extractItems(doc));
const from = +(process.argv[3] ?? 0), n = +(process.argv[4] ?? 20);
for (const l of lines.slice(from, from + n)) console.log(l.page, l.y.toFixed(1), l.cells.map((c) => `[${c.x0.toFixed(0)}-${c.x1.toFixed(0)} ${c.text}]`).join(' '));

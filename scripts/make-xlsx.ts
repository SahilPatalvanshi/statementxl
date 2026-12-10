/** Builds the styled workbook for a PDF so the template can be checked without the browser.
 *   npx tsx scripts/make-xlsx.ts file.pdf [password] */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { parseStatement } from '../src/engine/parser';
import { buildWorkbook, baseName } from '../src/lib/export';

const files = process.argv[2] ? [process.argv[2]] : readdirSync('samples/synthetic').filter((f) => f.endsWith('.pdf')).map((f) => `samples/synthetic/${f}`);
for (const f of files) {
  const doc = await getDocument({ data: new Uint8Array(readFileSync(f)), password: process.argv[3], verbosity: 0 }).promise;
  const r = await parseStatement(doc);
  const wb = await buildWorkbook(r);
  const out = `samples/out/${baseName(r, f.split('/').pop()!)}.xlsx`;
  writeFileSync(out, Buffer.from(await wb.xlsx.writeBuffer()));
  console.log(out, r.transactions.length);
}

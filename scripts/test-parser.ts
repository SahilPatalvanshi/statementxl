/**
 * Runs the parser over samples/ and reports accuracy.
 *   npx tsx scripts/test-parser.ts            # synthetic samples with expected JSON
 *   npx tsx scripts/test-parser.ts file.pdf   # any real statement (prints rows)
 */
import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { getDocument } from 'pdfjs-dist/legacy/build/pdf.mjs';
import { parseStatement } from '../src/engine/parser';

async function load(path: string, password?: string) {
  const data = new Uint8Array(readFileSync(path));
  return getDocument({ data, password, useSystemFonts: false, isEvalSupported: false, verbosity: 0 }).promise;
}

const arg = process.argv[2];
if (arg) {
  const doc = await load(arg, process.argv[3]);
  const r = await parseStatement(doc);
  console.log(JSON.stringify({ ...r, transactions: undefined }, null, 1));
  console.table(r.transactions.slice(0, 40).map((t) => ({ ...t, description: t.description.slice(0, 50) })));
  process.exit(0);
}

const dir = 'samples/synthetic';
let pass = 0;
let total = 0;
for (const f of readdirSync(dir).filter((x) => x.endsWith('.pdf'))) {
  const exp = JSON.parse(readFileSync(`${dir}/${f.replace('.pdf', '.expected.json')}`, 'utf8'));
  const doc = await load(`${dir}/${f}`);
  const r = await parseStatement(doc);
  const got = r.meta && r.transactions;
  const rows = exp.newestFirst ? [...got].reverse() : got;
  let ok = 0;
  const bad: string[] = [];
  exp.txns.forEach((e: { date: string; debit: number | null; credit: number | null; balance: number; desc: string }, i: number) => {
    const g = rows[i];
    const same = g && g.date === e.date && g.debit === e.debit && g.credit === e.credit && g.balance === e.balance &&
      g.description.replace(/\s+/g, '') === e.desc.replace(/\s+/g, '');
    if (same) ok++;
    else if (bad.length < 3) bad.push(`#${i} exp ${JSON.stringify(e)}\n      got ${JSON.stringify(g)}`);
  });
  total++;
  const good = ok === exp.txns.length && got.length === exp.txns.length;
  if (good) pass++;
  console.log(`${good ? 'PASS' : 'FAIL'} ${f.padEnd(12)} bank=${r.meta.bank} rows ${got.length}/${exp.txns.length} exact ${ok} balance-check ${r.balanceCheck?.toFixed(2)} ${r.ms.toFixed(0)}ms ${r.warnings.join(',')}`);
  for (const b of bad) console.log('   ', b);
}
console.log(`\n${pass}/${total} layouts exact`);
if (existsSync('samples/real')) console.log('Tip: run with a path to test files in samples/real');

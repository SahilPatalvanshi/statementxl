import { convertPdf } from '../lib/pdf';
import { configureOcr, setOcrPreprocess } from '../lib/ocr';
import type { ParseResult } from '../engine/types';

const FILES = [
  ...['hdfc', 'sbi', 'icici', 'axis', 'kotak', 'pnb', 'bob', 'canara', 'idfc', 'union', 'yes', 'paytm'].map((b) => `/samples/synthetic/${b}.pdf`),
  ...((import.meta.env.VITE_REAL_SAMPLES as string | undefined)?.split(',').filter(Boolean) ?? []),
];

function lev(a: string, b: string): number {
  const dp = Array.from({ length: b.length + 1 }, (_, i) => i);
  for (let i = 1; i <= a.length; i++) {
    let prev = dp[0];
    dp[0] = i;
    for (let j = 1; j <= b.length; j++) {
      const tmp = dp[j];
      dp[j] = Math.min(dp[j] + 1, dp[j - 1] + 1, prev + (a[i - 1] === b[j - 1] ? 0 : 1));
      prev = tmp;
    }
  }
  return dp[b.length];
}
const sim = (a: string, b: string) => {
  const x = a.replace(/\s+/g, '');
  const y = b.replace(/\s+/g, '');
  const m = Math.max(x.length, y.length);
  return m ? 1 - lev(x, y) / m : 1;
};

function compare(truth: ParseResult, ocr: ParseResult) {
  const key = (t: ParseResult['transactions'][number]) => `${t.date}|${t.debit}|${t.credit}|${t.balance}`;
  const pool = new Map<string, number[]>();
  ocr.transactions.forEach((t, i) => pool.set(key(t), [...(pool.get(key(t)) ?? []), i]));
  let exact = 0;
  let amounts = 0;
  let dates = 0;
  let descSim = 0;
  truth.transactions.forEach((t, i) => {
    const hit = pool.get(key(t))?.shift();
    const o = hit != null ? ocr.transactions[hit] : ocr.transactions[i];
    if (!o) return;
    if (hit != null) exact++;
    if (o.date === t.date) dates++;
    if (o.debit === t.debit && o.credit === t.credit && o.balance === t.balance) amounts++;
    descSim += sim(t.description, o.description);
  });
  const n = truth.transactions.length || 1;
  return { rows: `${ocr.transactions.length}/${truth.transactions.length}`, exact: exact / n, dates: dates / n, amounts: amounts / n, desc: descSim / n };
}

function degrade(c: HTMLCanvasElement): Promise<HTMLCanvasElement> {
  // Simulate an office scanner: slight blur, grey paper, speckle noise, JPEG at q=0.6.
  const out = document.createElement('canvas');
  out.width = c.width;
  out.height = c.height;
  const ctx = out.getContext('2d')!;
  ctx.filter = 'blur(0.8px) contrast(0.85) brightness(0.97)';
  ctx.drawImage(c, 0, 0);
  ctx.filter = 'none';
  const img = ctx.getImageData(0, 0, out.width, out.height);
  for (let i = 0; i < img.data.length; i += 4) {
    const n = (Math.random() - 0.5) * 40;
    img.data[i] += n;
    img.data[i + 1] += n;
    img.data[i + 2] += n;
  }
  ctx.putImageData(img, 0, 0);
  return new Promise((res) =>
    out.toBlob(async (b) => {
      const bmp = await createImageBitmap(b!);
      const f = document.createElement('canvas');
      f.width = bmp.width;
      f.height = bmp.height;
      f.getContext('2d')!.drawImage(bmp, 0, 0);
      res(f);
    }, 'image/jpeg', 0.6),
  );
}

const log = (s: string) => (document.getElementById('log')!.textContent += s + '\n');

async function run() {
  const mode = (document.getElementById('mode') as HTMLSelectElement).value;
  setOcrPreprocess(mode === 'scan' ? degrade : null);
  const val = (id: string) => (document.getElementById(id) as HTMLInputElement).value.trim();
  await configureOcr({ scale: +val('scale') || 3, psm: (val('psm') || '11') as never });
  const only = val('only').split(',').filter(Boolean);
  document.getElementById('log')!.textContent = '';
  const rows: Record<string, unknown>[] = [];
  for (const f of FILES.filter((x) => !only.length || only.some((o) => x.includes(o)))) {
    const blob = await fetch(f).then((r) => r.blob());
    const truth = await convertPdf(blob);
    const t0 = performance.now();
    const ocr = await convertPdf(blob, { forceOcr: true });
    const secs = (performance.now() - t0) / 1000;
    const c = compare(truth, ocr);
    const row = {
      file: f.split('/').pop(),
      pages: ocr.pages,
      ...c,
      balanceCheck: ocr.balanceCheck,
      repaired: ocr.warnings.find((w) => w.startsWith('ocr-repaired'))?.split(':')[1] ?? '0',
      secs: +secs.toFixed(1),
      secsPerPage: +(secs / ocr.pages).toFixed(2),
    };
    rows.push(row);
    log(JSON.stringify(row));
  }
  const pct = (x: unknown) => (typeof x === 'number' ? (x * 100).toFixed(1) + '%' : String(x));
  const cols = Object.keys(rows[0]);
  document.getElementById('out')!.innerHTML =
    `<table><tr>${cols.map((c) => `<th>${c}</th>`).join('')}</tr>` +
    rows.map((r) => `<tr>${cols.map((c) => `<td>${['exact', 'dates', 'amounts', 'desc', 'balanceCheck'].includes(c) ? pct(r[c]) : r[c]}</td>`).join('')}</tr>`).join('') +
    '</table>';
  (window as unknown as { __ocrResults: unknown }).__ocrResults = rows;
}

document.getElementById('go')!.addEventListener('click', () => void run());

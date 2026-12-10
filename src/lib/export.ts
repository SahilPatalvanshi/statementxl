import ExcelJS from 'exceljs';
import type { ParseResult, Transaction } from '../engine/types';
import { SITE } from '../site';

/* Brand palette (ARGB), same as the website. */
const C = {
  ink: 'FF13233A',
  ink2: 'FF2A3F5F',
  inkSoft: 'FFA9BACB',
  green: 'FF1E6B52',
  greenSoft: 'FFE3EFE9',
  red: 'FFB3261E',
  redSoft: 'FFFBE6E3',
  paper: 'FFF4F7F5',
  band: 'FFF8FAF9',
  rule: 'FFCFE0D8',
  line: 'FFE2E8E4',
  muted: 'FF5D6A72',
  white: 'FFFFFFFF',
};
const FONT = 'Calibri';

/** Indian grouping: 1,23,45,678.00 */
const INR = '[>=10000000]##\\,##\\,##\\,##0.00;[>=100000]##\\,##\\,##0.00;##,##0.00';
const INR_RS = '[>=10000000]"₹"##\\,##\\,##\\,##0.00;[>=100000]"₹"##\\,##\\,##0.00;"₹"##,##0.00';
const DATE = 'dd-mmm-yyyy';

const fill = (argb: string): ExcelJS.Fill => ({ type: 'pattern', pattern: 'solid', fgColor: { argb } });
const font = (o: Partial<ExcelJS.Font> = {}): Partial<ExcelJS.Font> => ({ name: FONT, size: 10.5, color: { argb: C.ink }, ...o });
const hair = (argb = C.line): Partial<ExcelJS.Border> => ({ style: 'thin', color: { argb } });

function toDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(Date.UTC(y, m - 1, d));
}
const nice = (iso: string | null) =>
  iso ? toDate(iso).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
const r2 = (n: number) => Math.round(n * 100) / 100;

export function baseName(r: ParseResult, fileName: string): string {
  const bank = (r.meta.bank ?? 'statement').replace(/\s*\(.*\)/, '').replace(/[^A-Za-z0-9]+/g, '-');
  const span = r.meta.periodFrom && r.meta.periodTo ? `${r.meta.periodFrom}_to_${r.meta.periodTo}` : fileName.replace(/\.pdf$/i, '');
  return `${bank}_${span}`.replace(/-+/g, '-');
}

function save(blob: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 2000);
}

/** For each row, the balance it should follow from (null when unknown). Mirrors the on-screen check. */
function predecessors(r: ParseResult): ({ row: number } | { value: number } | null)[] {
  const n = r.transactions.length;
  const rev = r.warnings.includes('newest-first');
  const out: ({ row: number } | { value: number } | null)[] = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    const p = rev ? i + 1 : i - 1;
    if (p < 0 || p >= n) out[i] = r.totals.opening == null ? null : { value: r.totals.opening };
    else out[i] = r.transactions[p].balance == null ? null : { row: p };
  }
  return out;
}

interface Month {
  start: string;
  count: number;
  credit: number;
  debit: number;
  closing: number | null;
}

function months(r: ParseResult): Month[] {
  const map = new Map<string, Month>();
  const chrono = r.warnings.includes('newest-first') ? [...r.transactions].reverse() : r.transactions;
  for (const t of chrono) {
    const key = t.date.slice(0, 7) + '-01';
    const m = map.get(key) ?? { start: key, count: 0, credit: 0, debit: 0, closing: null };
    m.count++;
    m.credit += t.credit ?? 0;
    m.debit += t.debit ?? 0;
    if (t.balance != null) m.closing = t.balance;
    map.set(key, m);
  }
  return [...map.values()].sort((a, b) => a.start.localeCompare(b.start));
}

export async function buildWorkbook(r: ParseResult): Promise<ExcelJS.Workbook> {
  const txns = r.transactions;
  const n = txns.length;
  const m = r.meta;
  const hasValueDate = txns.some((t) => t.valueDate);
  const hasRef = txns.some((t) => t.ref);
  const hasBal = txns.some((t) => t.balance != null);

  const wb = new ExcelJS.Workbook();
  wb.creator = SITE.name;
  wb.title = `${m.bank ?? 'Bank'} statement`;
  wb.subject = 'Bank statement converted to Excel';
  wb.description = `Converted with ${SITE.name} (${SITE.url}) inside the browser. The PDF was never uploaded.`;
  wb.created = new Date();

  const sm = wb.addWorksheet('Summary', {
    properties: { tabColor: { argb: C.ink } },
    views: [{ showGridLines: false }],
    pageSetup: { paperSize: 9, orientation: 'portrait', fitToPage: true, fitToWidth: 1, fitToHeight: 0, horizontalCentered: true },
  });

  /* ---------- Transactions sheet ---------- */
  const tx = wb.addWorksheet('Transactions', {
    properties: { tabColor: { argb: C.green } },
    views: [{ state: 'frozen', ySplit: 4, showGridLines: false, zoomScale: 100 }],
    pageSetup: {
      paperSize: 9,
      orientation: 'landscape',
      fitToPage: true,
      fitToWidth: 1,
      fitToHeight: 0,
      printTitlesRow: '4:4',
      horizontalCentered: true,
      margins: { left: 0.4, right: 0.4, top: 0.5, bottom: 0.6, header: 0.3, footer: 0.3 },
    },
    headerFooter: { oddFooter: `&L&8&K5D6A72${SITE.name}  |  converted in your browser&R&8&K5D6A72Page &P of &N` },
  });

  type Col = { key: string; head: string; width: number; kind: 'n' | 'date' | 'text' | 'money' | 'check' };
  const cols: Col[] = [
    { key: 'n', head: '#', width: 6, kind: 'n' },
    { key: 'date', head: 'Date', width: 13, kind: 'date' },
    ...(hasValueDate ? [{ key: 'vdate', head: 'Value date', width: 13, kind: 'date' } as Col] : []),
    { key: 'desc', head: 'Description', width: 60, kind: 'text' },
    ...(hasRef ? [{ key: 'ref', head: 'Cheque / Ref no.', width: 22, kind: 'text' } as Col] : []),
    { key: 'debit', head: 'Debit (₹)', width: 16, kind: 'money' },
    { key: 'credit', head: 'Credit (₹)', width: 16, kind: 'money' },
    ...(hasBal ? [{ key: 'bal', head: 'Balance (₹)', width: 18, kind: 'money' } as Col] : []),
    ...(hasBal ? [{ key: 'chk', head: 'Check', width: 9, kind: 'check' } as Col] : []),
  ];
  const L = (key: string) => {
    const i = cols.findIndex((c) => c.key === key);
    return i < 0 ? '' : String.fromCharCode(65 + i);
  };
  const last = String.fromCharCode(64 + cols.length);
  const FIRST = 5;
  const END = FIRST + n - 1;
  cols.forEach((c, i) => (tx.getColumn(i + 1).width = c.width));

  // Title band
  tx.getRow(1).height = 34;
  for (let i = 1; i <= cols.length; i++) tx.getCell(1, i).fill = fill(C.ink);
  tx.mergeCells(`A1:${L('desc')}1`);
  const t1 = tx.getCell('A1');
  t1.value = { richText: [
    { text: `  ${SITE.name}`, font: font({ size: 16, bold: true, color: { argb: C.white } }) },
    { text: '   Transactions', font: font({ size: 12, color: { argb: C.inkSoft } }) },
  ] };
  t1.alignment = { vertical: 'middle' };
  const after = String.fromCharCode(L('desc').charCodeAt(0) + 1);
  tx.mergeCells(`${after}1:${last}1`);
  const t2 = tx.getCell(`${after}1`);
  t2.value = [m.bank ?? 'Bank statement', m.accountNumber ? `A/c ${m.accountNumber}` : '', m.periodFrom ? `${nice(m.periodFrom)} to ${nice(m.periodTo)}` : '']
    .filter(Boolean)
    .join('   |   ') + '  ';
  t2.font = font({ size: 10, color: { argb: C.white } });
  t2.alignment = { vertical: 'middle', horizontal: 'right' };
  tx.getRow(2).height = 4;
  for (let i = 1; i <= cols.length; i++) tx.getCell(2, i).fill = fill(C.green);
  tx.getRow(3).height = 8;

  // Header
  const head = tx.getRow(4);
  head.height = 26;
  cols.forEach((c, i) => {
    const cell = head.getCell(i + 1);
    cell.value = c.head;
    cell.font = font({ bold: true, color: { argb: C.white } });
    cell.fill = fill(C.ink2);
    cell.alignment = { vertical: 'middle', horizontal: c.kind === 'money' ? 'right' : c.kind === 'n' || c.kind === 'check' ? 'center' : 'left', indent: c.kind === 'text' || c.kind === 'date' ? 1 : 0 };
    cell.border = { bottom: { style: 'medium', color: { argb: C.green } } };
  });

  // Rows
  const pre = predecessors(r);
  txns.forEach((t: Transaction, i) => {
    const row = tx.getRow(FIRST + i);
    row.height = 18;
    const R = FIRST + i;
    const vals: Record<string, ExcelJS.CellValue> = {
      n: i + 1,
      date: toDate(t.date),
      vdate: t.valueDate ? toDate(t.valueDate) : null,
      desc: t.description,
      ref: t.ref ?? null,
      debit: t.debit,
      credit: t.credit,
      bal: t.balance,
    };
    if (hasBal) {
      const p = pre[i];
      let formula = '';
      let result = '';
      if (t.balance != null && p) {
        const prevRef = 'row' in p ? `${L('bal')}${FIRST + p.row}` : String(p.value);
        const prevVal = 'row' in p ? (txns[p.row].balance as number) : p.value;
        formula = `IF(ABS(${prevRef}-N(${L('debit')}${R})+N(${L('credit')}${R})-${L('bal')}${R})<0.01,"✓","Check")`;
        result = Math.abs(prevVal - (t.debit ?? 0) + (t.credit ?? 0) - t.balance) < 0.011 ? '✓' : 'Check';
      }
      vals.chk = formula ? { formula, result } : null;
    }
    cols.forEach((c, ci) => {
      const cell = row.getCell(ci + 1);
      cell.value = vals[c.key] ?? null;
      cell.border = { bottom: hair() };
      switch (c.kind) {
        case 'n':
          cell.font = font({ size: 9, color: { argb: C.muted } });
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
          break;
        case 'date':
          cell.numFmt = DATE;
          cell.font = font();
          cell.alignment = { vertical: 'middle', indent: 1 };
          break;
        case 'text':
          cell.font = font(c.key === 'ref' ? { color: { argb: C.muted }, size: 10 } : {});
          cell.alignment = { vertical: 'middle', indent: 1 };
          break;
        case 'money':
          cell.numFmt = INR;
          cell.font = font(c.key === 'debit' ? { color: { argb: C.red } } : c.key === 'credit' ? { color: { argb: C.green } } : { bold: true });
          cell.alignment = { vertical: 'middle' };
          break;
        case 'check':
          cell.font = font({ bold: true, color: { argb: C.green } });
          cell.alignment = { horizontal: 'center', vertical: 'middle' };
          break;
      }
    });
  });

  // Totals row
  const TR = END + 1;
  const tot = tx.getRow(TR);
  tot.height = 24;
  cols.forEach((c, ci) => {
    const cell = tot.getCell(ci + 1);
    cell.fill = fill(C.paper);
    cell.border = { top: { style: 'double', color: { argb: C.ink } }, bottom: { style: 'thin', color: { argb: C.ink } } };
    cell.font = font({ bold: true });
    cell.alignment = { vertical: 'middle', indent: c.kind === 'text' ? 1 : 0 };
    if (c.key === 'desc') cell.value = `Total of ${n} transactions`;
    if (c.key === 'debit' || c.key === 'credit') {
      const sum = r2(txns.reduce((s, t) => s + ((c.key === 'debit' ? t.debit : t.credit) ?? 0), 0));
      cell.value = n ? { formula: `SUBTOTAL(109,${L(c.key)}${FIRST}:${L(c.key)}${END})`, result: sum } : 0;
      cell.numFmt = INR;
      cell.font = font({ bold: true, color: { argb: c.key === 'debit' ? C.red : C.green } });
    }
  });

  if (n) {
    tx.autoFilter = `A4:${last}${END}`;
    tx.addConditionalFormatting({
      ref: `A${FIRST}:${last}${END}`,
      rules: [
        ...(hasBal
          ? [{ type: 'expression' as const, priority: 1, formulae: [`$${L('chk')}${FIRST}="Check"`], style: { fill: { type: 'pattern' as const, pattern: 'solid' as const, bgColor: { argb: C.redSoft } }, font: { color: { argb: C.red } } } }]
          : []),
        { type: 'expression', priority: 2, formulae: [`MOD(ROW(),2)=0`], style: { fill: { type: 'pattern', pattern: 'solid', bgColor: { argb: C.band } } } },
      ],
    });
  }

  /* ---------- Summary sheet ---------- */
  const W = [2.5, 15, 15, 15, 15, 15, 15, 15, 15, 2.5];
  W.forEach((w, i) => (sm.getColumn(i + 1).width = w));
  const span = (a: string, b: string) => sm.mergeCells(`${a}:${b}`);
  const band = (row: number, argb: string, h: number) => {
    sm.getRow(row).height = h;
    for (let i = 1; i <= 10; i++) sm.getCell(row, i).fill = fill(argb);
  };

  band(1, C.ink, 10);
  band(2, C.ink, 30);
  band(3, C.ink, 22);
  band(4, C.ink, 10);
  band(5, C.green, 4);
  span('B2', 'F2');
  sm.getCell('B2').value = { richText: [
    { text: SITE.name, font: font({ size: 20, bold: true, color: { argb: C.white } }) },
  ] };
  sm.getCell('B2').alignment = { vertical: 'middle' };
  span('G2', 'I2');
  sm.getCell('G2').value = 'Bank statement summary';
  sm.getCell('G2').font = font({ size: 11, color: { argb: C.inkSoft } });
  sm.getCell('G2').alignment = { vertical: 'middle', horizontal: 'right' };
  span('B3', 'I3');
  sm.getCell('B3').value = [m.bank ?? 'Bank not recognised', m.periodFrom ? `${nice(m.periodFrom)} to ${nice(m.periodTo)}` : ''].filter(Boolean).join('   |   ');
  sm.getCell('B3').font = font({ size: 11, color: { argb: C.white } });
  sm.getCell('B3').alignment = { vertical: 'middle' };
  sm.getRow(6).height = 16;

  // KPI cards
  const debits = txns.filter((t) => t.debit).length;
  const credits = txns.filter((t) => t.credit).length;
  const txRange = (k: string) => `Transactions!${L(k)}${FIRST}:${L(k)}${END}`;
  const cards: { at: [string, string]; label: string; value: ExcelJS.CellValue; sub: string; accent: string }[] = [
    { at: ['B', 'C'], label: 'Opening balance', value: r.totals.opening, sub: m.periodFrom ? `On ${nice(m.periodFrom)}` : 'From the statement', accent: C.ink },
    { at: ['D', 'E'], label: 'Money in', value: n ? { formula: `SUM(${txRange('credit')})`, result: r2(r.totals.credit) } : 0, sub: `${credits} credit${credits === 1 ? '' : 's'}`, accent: C.green },
    { at: ['F', 'G'], label: 'Money out', value: n ? { formula: `SUM(${txRange('debit')})`, result: r2(r.totals.debit) } : 0, sub: `${debits} debit${debits === 1 ? '' : 's'}`, accent: C.red },
    { at: ['H', 'I'], label: 'Closing balance', value: r.totals.closing, sub: m.periodTo ? `On ${nice(m.periodTo)}` : 'From the statement', accent: C.ink },
  ];
  sm.getRow(7).height = 20;
  sm.getRow(8).height = 30;
  sm.getRow(9).height = 18;
  for (const c of cards) {
    const [a, b] = c.at;
    for (const row of [7, 8, 9]) {
      span(`${a}${row}`, `${b}${row}`);
      const cell = sm.getCell(`${a}${row}`);
      cell.fill = fill(C.paper);
      cell.border = {
        left: { style: 'thick', color: { argb: c.accent } },
        top: row === 7 ? hair(C.rule) : undefined,
        bottom: row === 9 ? hair(C.rule) : undefined,
        right: hair(C.rule),
      };
      cell.alignment = { vertical: 'middle', indent: 1 };
    }
    sm.getCell(`${a}7`).value = c.label;
    sm.getCell(`${a}7`).font = font({ size: 9.5, color: { argb: C.muted } });
    const v = sm.getCell(`${a}8`);
    v.value = c.value ?? 'Not shown';
    v.numFmt = INR_RS;
    v.font = font({ size: 16, bold: true, color: { argb: c.accent } });
    v.alignment = { horizontal: 'left', vertical: 'middle', indent: 1 };
    sm.getCell(`${a}9`).value = c.sub;
    sm.getCell(`${a}9`).font = font({ size: 9, color: { argb: C.muted } });
  }

  // Section heading helper
  let row = 11;
  const heading = (text: string, from = 'B', to = 'I') => {
    sm.getRow(row).height = 22;
    span(`${from}${row}`, `${to}${row}`);
    const cell = sm.getCell(`${from}${row}`);
    cell.value = text;
    cell.font = font({ size: 12.5, bold: true });
    cell.alignment = { vertical: 'bottom' };
    cell.border = { bottom: { style: 'medium', color: { argb: C.green } } };
    row++;
  };

  // Details
  heading('Statement details');
  const pct = r.balanceCheck == null ? null : Math.round(r.balanceCheck * 100);
  const details: [string, string | number][] = [
    ['Bank', m.bank ?? 'Not recognised'],
    ['Account number', m.accountNumber ?? 'Not found on the statement'],
    ['IFSC', m.ifsc ?? 'Not found on the statement'],
    ['Statement period', m.periodFrom ? `${nice(m.periodFrom)} to ${nice(m.periodTo)}` : 'Not found on the statement'],
    ['Transactions', n],
    ['Running-balance check', pct == null ? 'No running balance on this statement' : pct >= 99 ? 'Every running balance matches the bank' : `${pct}% of rows match. Rows marked "Check" need a look.`],
    ['Read with', r.warnings.includes('ocr') ? 'OCR (scanned PDF), on your device' : 'PDF text layer, on your device'],
    ['Converted on', new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })],
  ];
  for (const [k, v] of details) {
    sm.getRow(row).height = 19;
    span(`B${row}`, `C${row}`);
    span(`D${row}`, `I${row}`);
    const kc = sm.getCell(`B${row}`);
    kc.value = k;
    kc.font = font({ color: { argb: C.muted } });
    const vc = sm.getCell(`D${row}`);
    vc.value = v;
    vc.font = font({ bold: k === 'Bank', color: { argb: k === 'Running-balance check' && pct != null && pct < 99 ? C.red : C.ink } });
    vc.alignment = { horizontal: 'left', vertical: 'middle' };
    kc.alignment = { vertical: 'middle' };
    for (const c of ['B', 'D']) sm.getCell(`${c}${row}`).border = { bottom: hair() };
    row++;
  }
  row++;

  // Month by month
  const ms = months(r);
  if (ms.length && n) {
    heading('Month by month');
    const mh = ['Month', 'Transactions', 'Money in (₹)', 'Money out (₹)', 'Net (₹)', 'Closing balance (₹)'];
    const mcols = ['B', 'C', 'D', 'E', 'F', 'G'];
    sm.getRow(row).height = 22;
    mh.forEach((h, i) => {
      const cell = sm.getCell(`${mcols[i]}${row}`);
      cell.value = h;
      cell.font = font({ bold: true, size: 10, color: { argb: C.white } });
      cell.fill = fill(C.ink2);
      cell.alignment = { vertical: 'middle', horizontal: i === 0 ? 'left' : 'right', indent: i === 0 ? 1 : 0, wrapText: true };
    });
    row++;
    const top = row;
    const dates = `Transactions!$${L('date')}$${FIRST}:$${L('date')}$${END}`;
    const sumifs = (k: string, at: string) =>
      `SUMIFS(Transactions!$${L(k)}$${FIRST}:$${L(k)}$${END},${dates},">="&${at},${dates},"<"&EDATE(${at},1))`;
    for (const mo of ms) {
      const at = `$B${row}`;
      sm.getRow(row).height = 19;
      const cells: [string, ExcelJS.CellValue, string?][] = [
        ['B', toDate(mo.start), 'mmm yyyy'],
        ['C', { formula: `COUNTIFS(${dates},">="&${at},${dates},"<"&EDATE(${at},1))`, result: mo.count }, '0'],
        ['D', { formula: sumifs('credit', at), result: r2(mo.credit) }, INR],
        ['E', { formula: sumifs('debit', at), result: r2(mo.debit) }, INR],
        ['F', { formula: `D${row}-E${row}`, result: r2(mo.credit - mo.debit) }, INR],
        ['G', mo.closing, INR],
      ];
      for (const [c, v, f] of cells) {
        const cell = sm.getCell(`${c}${row}`);
        cell.value = v;
        if (f) cell.numFmt = f;
        const neg = c === 'F' && mo.credit - mo.debit < 0;
        cell.font = font({ bold: c === 'B', color: { argb: c === 'D' ? C.green : c === 'E' || neg ? C.red : C.ink } });
        cell.alignment = { vertical: 'middle', horizontal: c === 'B' ? 'left' : 'right', indent: c === 'B' ? 1 : 0 };
        cell.border = { bottom: hair() };
      }
      row++;
    }
    const bottom = row - 1;
    // Totals
    sm.getRow(row).height = 22;
    const totals: [string, ExcelJS.CellValue][] = [
      ['B', 'Total'],
      ['C', { formula: `SUM(C${top}:C${bottom})`, result: n }],
      ['D', { formula: `SUM(D${top}:D${bottom})`, result: r2(r.totals.credit) }],
      ['E', { formula: `SUM(E${top}:E${bottom})`, result: r2(r.totals.debit) }],
      ['F', { formula: `D${row}-E${row}`, result: r2(r.totals.credit - r.totals.debit) }],
      ['G', r.totals.closing],
    ];
    for (const [c, v] of totals) {
      const cell = sm.getCell(`${c}${row}`);
      cell.value = v;
      cell.numFmt = c === 'C' ? '0' : INR;
      cell.font = font({ bold: true });
      cell.fill = fill(C.paper);
      cell.alignment = { vertical: 'middle', horizontal: c === 'B' ? 'left' : 'right', indent: c === 'B' ? 1 : 0 };
      cell.border = { top: { style: 'double', color: { argb: C.ink } } };
    }
    sm.addConditionalFormatting({
      ref: `D${top}:D${bottom}`,
      rules: [{ type: 'dataBar', priority: 1, cfvo: [{ type: 'min' }, { type: 'max' }], color: { argb: 'FF8CC7AE' }, gradient: false } as unknown as ExcelJS.ConditionalFormattingRule],
    });
    sm.addConditionalFormatting({
      ref: `E${top}:E${bottom}`,
      rules: [{ type: 'dataBar', priority: 2, cfvo: [{ type: 'min' }, { type: 'max' }], color: { argb: 'FFE9A39C' }, gradient: false } as unknown as ExcelJS.ConditionalFormattingRule],
    });
    row += 2;
  }

  // Largest transactions
  const largest = (k: 'credit' | 'debit') =>
    txns
      .filter((t) => t[k])
      .sort((a, b) => (b[k] as number) - (a[k] as number))
      .slice(0, 5);
  const blocks: [string, 'credit' | 'debit', string, string, string, string][] = [
    ['Largest money in', 'credit', 'B', 'C', 'D', 'E'],
    ['Largest money out', 'debit', 'F', 'G', 'H', 'I'],
  ];
  if (n) {
    const start = row;
    for (const [title, k, a, b, c, d] of blocks) {
      row = start;
      sm.getRow(row).height = 22;
      span(`${a}${row}`, `${d}${row}`);
      const h = sm.getCell(`${a}${row}`);
      h.value = title;
      h.font = font({ size: 12.5, bold: true });
      h.alignment = { vertical: 'bottom' };
      h.border = { bottom: { style: 'medium', color: { argb: k === 'credit' ? C.green : C.red } } };
      row++;
      for (const t of largest(k)) {
        sm.getRow(row).height = 19;
        const dc = sm.getCell(`${a}${row}`);
        dc.value = toDate(t.date);
        dc.numFmt = 'dd-mmm-yy';
        dc.font = font({ size: 10, color: { argb: C.muted } });
        span(`${b}${row}`, `${c}${row}`);
        const desc = sm.getCell(`${b}${row}`);
        desc.value = t.description.length > 42 ? t.description.slice(0, 41) + '…' : t.description;
        desc.font = font({ size: 10 });
        const amt = sm.getCell(`${d}${row}`);
        amt.value = t[k];
        amt.numFmt = INR;
        amt.font = font({ bold: true, color: { argb: k === 'credit' ? C.green : C.red } });
        for (const col of [a, b, d]) {
          sm.getCell(`${col}${row}`).border = { bottom: hair() };
          sm.getCell(`${col}${row}`).alignment = { ...(sm.getCell(`${col}${row}`).alignment ?? {}), vertical: 'middle' };
        }
        row++;
      }
    }
    row = start + 7;
  }

  // Footer note
  row++;
  span(`B${row}`, `I${row}`);
  const note = sm.getCell(`B${row}`);
  note.value = {
    richText: [
      { text: `Made with ${SITE.name}. `, font: font({ size: 9, bold: true, color: { argb: C.muted } }) },
      { text: 'Converted inside your browser: the statement was never uploaded. Always keep the original PDF as the official record.', font: font({ size: 9, color: { argb: C.muted } }) },
    ],
  };
  note.alignment = { wrapText: true, vertical: 'top' };
  sm.getRow(row).height = 26;
  row++;
  span(`B${row}`, `I${row}`);
  const link = sm.getCell(`B${row}`);
  link.value = { text: SITE.url.replace(/^https?:\/\//, ''), hyperlink: SITE.url };
  link.font = font({ size: 9, color: { argb: C.green }, underline: true });

  wb.views = [{ x: 0, y: 0, width: 20000, height: 12000, firstSheet: 0, activeTab: 0, visibility: 'visible' }];
  return wb;
}

export async function downloadXlsx(r: ParseResult, fileName: string) {
  const wb = await buildWorkbook(r);
  const buf = await wb.xlsx.writeBuffer();
  save(new Blob([buf], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), baseName(r, fileName) + '.xlsx');
}

const HEAD = ['Date', 'Value date', 'Description', 'Cheque / Ref no.', 'Debit', 'Credit', 'Balance'];

export function downloadCsv(r: ParseResult, fileName: string) {
  const esc = (v: unknown) => {
    const s = v == null ? '' : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  const lines = [HEAD.join(',')];
  for (const t of r.transactions) {
    lines.push([t.date, t.valueDate ?? '', t.description, t.ref ?? '', t.debit?.toFixed(2) ?? '', t.credit?.toFixed(2) ?? '', t.balance?.toFixed(2) ?? ''].map(esc).join(','));
  }
  // BOM so Excel opens UTF-8 correctly
  save(new Blob(['﻿' + lines.join('\r\n')], { type: 'text/csv;charset=utf-8' }), baseName(r, fileName) + '.csv');
}

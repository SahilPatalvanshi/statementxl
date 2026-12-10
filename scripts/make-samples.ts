/**
 * Generates SYNTHETIC bank statements that imitate the table layouts of common
 * Indian banks. All names, numbers and transactions are fake. Used only for
 * parser regression tests — real statements must still be tested by hand.
 *
 *   npx tsx scripts/make-samples.ts
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { PDFDocument, StandardFonts, rgb, type PDFFont, type PDFPage } from 'pdf-lib';

type Kind = 'date' | 'valueDate' | 'description' | 'ref' | 'debit' | 'credit' | 'amount' | 'drcr' | 'balance' | 'serial' | 'other';
interface Col { label: string; kind: Kind; w: number; align?: 'l' | 'r' }
interface Layout {
  file: string;
  bank: string;
  ifsc: string;
  cols: Col[];
  date: (d: Date) => string;
  balanceSuffix?: boolean; // "12,345.00 Cr"
  amountSuffix?: boolean; // single amount column with Cr/Dr suffix
  wrap: number; // narration chars per line
  centred?: boolean; // date/amount on middle line of a wrapped row
  newestFirst?: boolean;
  fontSize?: number;
  rowsPerPage?: number;
  landscape?: boolean;
  grouping?: 'in' | 'intl';
}

const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const p2 = (n: number) => String(n).padStart(2, '0');
const dmy = (sep: string, yy = false) => (d: Date) => `${p2(d.getUTCDate())}${sep}${p2(d.getUTCMonth() + 1)}${sep}${yy ? String(d.getUTCFullYear()).slice(2) : d.getUTCFullYear()}`;
const dMonY = (sep: string, yy = false, upper = false) => (d: Date) => {
  const m = MON[d.getUTCMonth()];
  return `${p2(d.getUTCDate())}${sep}${upper ? m.toUpperCase() : m}${sep}${yy ? String(d.getUTCFullYear()).slice(2) : d.getUTCFullYear()}`;
};

function inr(n: number, grouping: 'in' | 'intl' = 'in'): string {
  const [i, f] = Math.abs(n).toFixed(2).split('.');
  let s: string;
  if (grouping === 'intl') s = i.replace(/\B(?=(\d{3})+(?!\d))/g, ',');
  else {
    const last3 = i.slice(-3);
    const rest = i.slice(0, -3);
    s = (rest ? rest.replace(/\B(?=(\d{2})+(?!\d))/g, ',') + ',' : '') + last3;
  }
  return s + '.' + f;
}

// deterministic RNG
let seed = 42;
const rnd = () => ((seed = (seed * 1103515245 + 12345) % 2147483648) / 2147483648);
const pick = <T,>(a: T[]) => a[Math.floor(rnd() * a.length)];

const PAYEES = ['SWIGGY', 'ZOMATO', 'AMAZON PAY', 'FLIPKART', 'RELIANCE JIO', 'BESCOM', 'IRCTC', 'BIGBASKET', 'UBER INDIA', 'OLA', 'PHONEPE', 'DMART', 'APOLLO PHARMACY', 'MAKEMYTRIP', 'HP PETROL PUMP', 'RAMESH KUMAR', 'SUNITA DEVI', 'ANIL TRADERS'];
function narration(credit: boolean): string {
  const n = Math.floor(rnd() * 1e12);
  const vpa = pick(PAYEES).toLowerCase().replace(/\s+/g, '') + '@' + pick(['ybl', 'okaxis', 'paytm', 'oksbi', 'icici']);
  if (credit) return pick([
    `NEFT CR-HDFC0000123-ACME TECHNOLOGIES PVT LTD-SALARY ${pick(MON).toUpperCase()} 2024-N${n}`,
    `UPI/${n}/${pick(PAYEES)}/${vpa}/Payment from friend`,
    `IMPS-${n}-SUNITA DEVI-SBIN0001234-XXXXXX7890-RENT SHARE`,
    `INT.PD:01-04-2024 TO 30-06-2024`,
    `CASH DEPOSIT BY SELF AT BRANCH ${n % 1000}`,
  ]);
  return pick([
    `UPI/${n}/${pick(PAYEES)}/${vpa}/UPI`,
    `POS ${n % 10000} ${pick(PAYEES)} BANGALORE IN`,
    `ATM WDL ${n % 100000} MG ROAD BRANCH ATM`,
    `ACH D- TP ACH ${pick(['HDFC MF', 'LIC OF INDIA', 'BAJAJ FINANCE'])}-${n}`,
    `NEFT DR-ICIC0001234-${pick(PAYEES)}-NETBANK, MUM-N${n}-INVOICE PAYMENT`,
    `BIL/ONL/${n}/${pick(['ELECTRICITY', 'MOBILE', 'DTH', 'CREDIT CARD'])}/${pick(PAYEES)}`,
  ]);
}

interface Tx { date: Date; desc: string; ref: string; debit: number | null; credit: number | null; balance: number }
function makeTxns(count: number): { txns: Tx[]; opening: number } {
  const opening = Math.round(rnd() * 8000000) / 100 + 5000;
  let bal = opening;
  let d = new Date(Date.UTC(2024, 3, 1));
  const txns: Tx[] = [];
  for (let i = 0; i < count; i++) {
    d = new Date(d.getTime() + Math.floor(rnd() * 2.2) * 86400000);
    const credit = rnd() < 0.3;
    const amt = Math.round((credit ? rnd() * 6000000 : rnd() * 1500000) + 100) / 100;
    if (!credit && amt > bal) { i--; continue; }
    bal = Math.round((bal + (credit ? amt : -amt)) * 100) / 100;
    txns.push({ date: d, desc: narration(credit), ref: rnd() < 0.5 ? String(Math.floor(rnd() * 1e10)).padStart(10, '0') : '', debit: credit ? null : amt, credit: credit ? amt : null, balance: bal });
  }
  return { txns, opening };
}

function wrapText(s: string, n: number): string[] {
  const out: string[] = [];
  let rest = s;
  while (rest.length > n) {
    let cut = rest.lastIndexOf(' ', n);
    if (cut < n * 0.5) cut = n;
    out.push(rest.slice(0, cut).trim());
    rest = rest.slice(cut).trim();
  }
  if (rest) out.push(rest);
  return out;
}

function wrapWidth(s: string, fits: (s: string) => boolean): string[] {
  const out: string[] = [];
  let line = '';
  for (const word of s.split(' ')) {
    const trial = line ? line + ' ' + word : word;
    if (fits(trial)) { line = trial; continue; }
    if (line) out.push(line);
    line = word;
    while (!fits(line)) {
      let k = line.length - 1;
      while (k > 1 && !fits(line.slice(0, k))) k--;
      out.push(line.slice(0, k));
      line = line.slice(k);
    }
  }
  if (line) out.push(line);
  return out;
}

function draw(page: PDFPage, font: PDFFont, text: string, x: number, y: number, w: number, size: number, align: 'l' | 'r' = 'l') {
  const tw = font.widthOfTextAtSize(text, size);
  page.drawText(text, { x: align === 'r' ? x + w - tw - 3 : x + 3, y, size, font, color: rgb(0.1, 0.1, 0.12) });
}

async function build(L: Layout) {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  const bold = await doc.embedFont(StandardFonts.HelveticaBold);
  const size = L.fontSize ?? 7.5;
  const [PW, PH] = L.landscape ? [842, 595] : [595, 842];
  const { txns, opening } = makeTxns(46);
  const rows = L.newestFirst ? [...txns].reverse() : txns;
  const lh = size * 1.35;
  const totalW = L.cols.reduce((s, c) => s + c.w, 0);
  const x0 = (PW - totalW) / 2;
  const g = L.grouping ?? 'in';

  let page!: PDFPage;
  let y = 0;
  let pageNo = 0;
  const newPage = () => {
    page = doc.addPage([PW, PH]);
    pageNo++;
    y = PH - 40;
    if (pageNo === 1) {
      page.drawText(L.bank, { x: x0, y, size: 14, font: bold });
      y -= 18;
      for (const s of [
        `Account Holder : MR TEST CUSTOMER`,
        `Account No : 50100${pageNo}23456789     IFSC : ${L.ifsc}`,
        `Statement of account for the period from ${L.date(txns[0].date)} to ${L.date(txns[txns.length - 1].date)}`,
        `Opening Balance : ${inr(opening, g)}`,
      ]) {
        page.drawText(s, { x: x0, y, size: 8, font });
        y -= 11;
      }
      y -= 8;
    }
    // header (supports two-line labels via \n)
    const hl = Math.max(...L.cols.map((c) => c.label.split('\n').length));
    page.drawRectangle({ x: x0, y: y - (hl - 1) * lh - 3, width: totalW, height: hl * lh + 2, color: rgb(0.9, 0.92, 0.95) });
    let x = x0;
    for (const c of L.cols) {
      c.label.split('\n').forEach((part, i) => draw(page, bold, part, x, y - i * lh, c.w, size, c.align));
      x += c.w;
    }
    y -= hl * lh + 4;
  };
  newPage();
  let perPage = 0;
  rows.forEach((t, idx) => {
    const dcol = L.cols.find((c) => c.kind === 'description')!;
    const desc = wrapWidth(t.desc, (s) => font.widthOfTextAtSize(s, size) <= dcol.w - 8);
    const n = desc.length;
    if (y - n * lh < 60 || (L.rowsPerPage && perPage >= L.rowsPerPage)) {
      page.drawText(`Page ${pageNo}`, { x: PW / 2 - 15, y: 30, size: 7, font });
      newPage();
      perPage = 0;
    }
    const mid = L.centred ? Math.floor((n - 1) / 2) : 0;
    let x = x0;
    for (const c of L.cols) {
      let v = '';
      const k = c.kind;
      if (k === 'date' || k === 'valueDate') v = L.date(t.date);
      else if (k === 'serial') v = String(idx + 1);
      else if (k === 'ref') v = t.ref;
      else if (k === 'debit') v = t.debit != null ? inr(t.debit, g) : (L.cols.some((cc) => cc.kind === 'credit') && L.file.includes('sbi') ? '' : '');
      else if (k === 'credit') v = t.credit != null ? inr(t.credit, g) : '';
      else if (k === 'amount') v = inr((t.debit ?? t.credit)!, g) + (L.amountSuffix ? (t.debit != null ? ' Dr' : ' Cr') : '');
      else if (k === 'drcr') v = t.debit != null ? 'DR' : 'CR';
      else if (k === 'balance') v = inr(t.balance, g) + (L.balanceSuffix ? ' Cr' : '');
      else if (k === 'other') v = String(1000 + (idx % 7));
      if (k === 'description') desc.forEach((line, i) => draw(page, font, line, x, y - i * lh, c.w, size, 'l'));
      else if (v) draw(page, font, v, x, y - mid * lh, c.w, size, c.align);
      x += c.w;
    }
    y -= n * lh + size * 0.5;
    perPage++;
  });
  page.drawText(`Closing Balance : ${inr(txns[txns.length - 1].balance, g)}`, { x: x0, y: y - 10, size: 8, font: bold });
  page.drawText('This is a computer generated statement and does not require a signature.', { x: x0, y: y - 24, size: 7, font });
  page.drawText(`Page ${pageNo}`, { x: PW / 2 - 15, y: 30, size: 7, font });

  const bytes = await doc.save();
  writeFileSync(`samples/synthetic/${L.file}.pdf`, bytes);
  writeFileSync(`samples/synthetic/${L.file}.expected.json`, JSON.stringify({
    bank: L.bank, opening, newestFirst: !!L.newestFirst,
    txns: txns.map((t) => ({ date: t.date.toISOString().slice(0, 10), debit: t.debit, credit: t.credit, balance: t.balance, desc: t.desc })),
  }, null, 1));
}

const R = 'r' as const;
const LAYOUTS: Layout[] = [
  { file: 'hdfc', bank: 'HDFC BANK LTD', ifsc: 'HDFC0001234', date: dmy('/', true), wrap: 40,
    cols: [{ label: 'Date', kind: 'date', w: 42 }, { label: 'Narration', kind: 'description', w: 170 }, { label: 'Chq./Ref.No.', kind: 'ref', w: 70 }, { label: 'Value Dt', kind: 'valueDate', w: 42 }, { label: 'Withdrawal Amt.', kind: 'debit', w: 70, align: R }, { label: 'Deposit Amt.', kind: 'credit', w: 70, align: R }, { label: 'Closing Balance', kind: 'balance', w: 75, align: R }] },
  { file: 'sbi', bank: 'State Bank of India', ifsc: 'SBIN0001234', date: dMonY(' '), wrap: 34,
    cols: [{ label: 'Txn Date', kind: 'date', w: 50 }, { label: 'Value\nDate', kind: 'valueDate', w: 50 }, { label: 'Description', kind: 'description', w: 150 }, { label: 'Ref No./Cheque\nNo.', kind: 'ref', w: 75 }, { label: 'Debit', kind: 'debit', w: 70, align: R }, { label: 'Credit', kind: 'credit', w: 70, align: R }, { label: 'Balance', kind: 'balance', w: 75, align: R }] },
  { file: 'icici', bank: 'ICICI Bank', ifsc: 'ICIC0001234', date: dmy('/'), wrap: 30, centred: true, landscape: true,
    cols: [{ label: 'S No.', kind: 'serial', w: 30 }, { label: 'Value Date', kind: 'valueDate', w: 60 }, { label: 'Transaction\nDate', kind: 'date', w: 60 }, { label: 'Cheque Number', kind: 'ref', w: 70 }, { label: 'Transaction Remarks', kind: 'description', w: 160 }, { label: 'Withdrawal Amount\n(INR )', kind: 'debit', w: 95, align: R }, { label: 'Deposit Amount\n(INR )', kind: 'credit', w: 95, align: R }, { label: 'Balance (INR )', kind: 'balance', w: 95, align: R }] },
  { file: 'axis', bank: 'AXIS BANK', ifsc: 'UTIB0001234', date: dmy('-'), wrap: 42,
    cols: [{ label: 'Tran Date', kind: 'date', w: 52 }, { label: 'Chq No', kind: 'ref', w: 55 }, { label: 'Particulars', kind: 'description', w: 180 }, { label: 'Debit', kind: 'debit', w: 65, align: R }, { label: 'Credit', kind: 'credit', w: 65, align: R }, { label: 'Balance', kind: 'balance', w: 70, align: R }, { label: 'Init.\nBr', kind: 'other', w: 30 }] },
  { file: 'kotak', bank: 'Kotak Mahindra Bank', ifsc: 'KKBK0001234', date: dMonY('-', true), wrap: 44, balanceSuffix: true, amountSuffix: false,
    cols: [{ label: 'Date', kind: 'date', w: 50 }, { label: 'Narration', kind: 'description', w: 190 }, { label: 'Chq/Ref No', kind: 'ref', w: 75 }, { label: 'Amount', kind: 'amount', w: 70, align: R }, { label: 'Dr / Cr', kind: 'drcr', w: 35 }, { label: 'Balance', kind: 'balance', w: 85, align: R }] },
  { file: 'pnb', bank: 'Punjab National Bank', ifsc: 'PUNB0123400', date: dmy('/'), wrap: 40, balanceSuffix: true,
    cols: [{ label: 'Txn Date', kind: 'date', w: 52 }, { label: 'Cheque No.', kind: 'ref', w: 55 }, { label: 'Description', kind: 'description', w: 175 }, { label: 'Dr Amount', kind: 'debit', w: 70, align: R }, { label: 'Cr Amount', kind: 'credit', w: 70, align: R }, { label: 'Balance', kind: 'balance', w: 85, align: R }] },
  { file: 'bob', bank: 'Bank of Baroda', ifsc: 'BARB0ABCDEF', date: dmy('-'), wrap: 40, newestFirst: true,
    cols: [{ label: 'DATE', kind: 'date', w: 52 }, { label: 'NARRATION', kind: 'description', w: 175 }, { label: 'CHQ.NO.', kind: 'ref', w: 60 }, { label: 'WITHDRAWAL(DR)', kind: 'debit', w: 72, align: R }, { label: 'DEPOSIT(CR)', kind: 'credit', w: 72, align: R }, { label: 'BALANCE(INR)', kind: 'balance', w: 75, align: R }] },
  { file: 'canara', bank: 'Canara Bank', ifsc: 'CNRB0001234', date: dmy('-'), wrap: 45, amountSuffix: true,
    cols: [{ label: 'Txn Date', kind: 'date', w: 52 }, { label: 'Value Date', kind: 'valueDate', w: 52 }, { label: 'Cheque No.', kind: 'ref', w: 50 }, { label: 'Description', kind: 'description', w: 190 }, { label: 'Amount', kind: 'amount', w: 80, align: R }, { label: 'Balance', kind: 'balance', w: 80, align: R }] },
  { file: 'idfc', bank: 'IDFC FIRST Bank', ifsc: 'IDFB0040101', date: dMonY(' ', false), wrap: 38, grouping: 'intl',
    cols: [{ label: 'Transaction\nDate', kind: 'date', w: 58 }, { label: 'Value\nDate', kind: 'valueDate', w: 58 }, { label: 'Particulars', kind: 'description', w: 165 }, { label: 'Cheque\nNo.', kind: 'ref', w: 45 }, { label: 'Debit', kind: 'debit', w: 68, align: R }, { label: 'Credit', kind: 'credit', w: 68, align: R }, { label: 'Balance', kind: 'balance', w: 72, align: R }] },
  { file: 'union', bank: 'Union Bank of India', ifsc: 'UBIN0512345', date: dmy('/'), wrap: 48,
    cols: [{ label: 'Date', kind: 'date', w: 52 }, { label: 'Tran Id', kind: 'ref', w: 55 }, { label: 'Remarks', kind: 'description', w: 200 }, { label: 'Amount(Rs.)', kind: 'amount', w: 75, align: R }, { label: 'Balance(Rs.)', kind: 'balance', w: 85, align: R }] },
  { file: 'yes', bank: 'YES BANK', ifsc: 'YESB0000123', date: dMonY('-', false, true), wrap: 40,
    cols: [{ label: 'Transaction Date', kind: 'date', w: 72 }, { label: 'Value Date', kind: 'valueDate', w: 55 }, { label: 'Description', kind: 'description', w: 153 }, { label: 'Withdrawals', kind: 'debit', w: 72, align: R }, { label: 'Deposits', kind: 'credit', w: 72, align: R }, { label: 'Running Balance', kind: 'balance', w: 78, align: R }] },
  { file: 'paytm', bank: 'Paytm Payments Bank', ifsc: 'PYTM0123456', date: dMonY(' '), wrap: 50,
    cols: [{ label: 'Date & Time', kind: 'date', w: 60 }, { label: 'Transaction Details', kind: 'description', w: 220 }, { label: 'Amount', kind: 'amount', w: 80, align: R }, { label: 'Available Balance', kind: 'balance', w: 85, align: R }] },
];

mkdirSync('samples/synthetic', { recursive: true });
for (const L of LAYOUTS) {
  seed = L.file.split('').reduce((s, c) => s * 31 + c.charCodeAt(0), 7) % 2147483647;
  await build(L);
  console.log('wrote', L.file);
}

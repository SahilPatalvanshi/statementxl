import { detectBank } from './banks';
import { buildLines, extractItems, type PdfDocLike, type WordLine } from './layout';
import type { Cell, ColKind, Column, ParseResult, RawItem, StatementMeta, Transaction } from './types';
import { leadingDate, looksLikeMoney, parseAmount, parseDate, round2, isAmount } from './values';

/* ------------------------------------------------------------------ header */

/** Header words, used to undo OCR misspellings like "Crodt" -> "credit". */
const VOCAB = ['date', 'value', 'transaction', 'narration', 'description', 'particulars', 'details', 'remarks', 'reference', 'cheque', 'withdrawal', 'withdrawals', 'deposit', 'deposits', 'debit', 'credit', 'balance', 'amount', 'closing', 'running', 'available'];

function editDistance(a: string, b: string): number {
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

function fuzzyWord(w: string): string {
  if (w.length < 4 || VOCAB.includes(w)) return w;
  let best = w;
  let bestD = w.length >= 5 ? 3 : 2; // accept up to 2 edits on 5+ letter words ("crodt" -> credit)
  for (const v of VOCAB) {
    if (Math.abs(v.length - w.length) > 2) continue;
    const d = editDistance(w, v);
    if (d < bestD) {
      bestD = d;
      best = v;
    }
  }
  return best;
}

export function classifyLabel(raw: string): ColKind | null {
  const s = raw.toLowerCase().replace(/[^a-z/#&() ]+/g, ' ').replace(/\s+/g, ' ').trim().split(' ').map(fuzzyWord).join(' ');
  if (!s) return null;
  if (/^(s ?no|sr ?no|sl ?no|serial|#|no)\b/.test(s)) return 'serial';
  if (/value ?(date|dt)\b/.test(s)) return 'valueDate';
  if (/balance|bal\b/.test(s)) return 'balance';
  if (/^(dr ?\/ ?cr|cr ?\/ ?dr|debit ?\/ ?credit|type|txn type)$/.test(s)) return 'drcr';
  if (/withdrawal|debit|^dr\b|\(dr\)|paid out|money out|^payments?\b/.test(s)) return 'debit';
  if (/deposit|credit|^cr\b|\(cr\)|paid in|money in|^receipts?\b/.test(s)) return 'credit';
  if (/\bdate\b|^dt$|^txn dt$|^tran dt$/.test(s)) return 'date';
  if (/^(transaction|txn|tran) (reference|ref|details|remarks|particulars|description|narration)$/.test(s)) return 'description';
  if (/chq|cheque|\bref\b|reference|instrument|utr/.test(s)) return 'ref';
  if (/narration|description|particular|details|remarks|transaction/.test(s)) return 'description';
  if (/amount|\bamt\b/.test(s)) return 'amount';
  if (/branch|init|code/.test(s)) return 'other';
  return null;
}

interface Phrase {
  text: string;
  x0: number;
  x1: number;
}

function phrasesOf(line: WordLine): Phrase[] {
  return line.cells.map((c) => ({ text: c.text, x0: c.x0, x1: c.x1 }));
}

const STARTERS = new Set(['value', 'txn', 'tran', 'transaction', 'description', 'narration', 'particulars', 'details', 'remarks', 'withdrawal', 'withdrawals', 'deposit', 'deposits', 'debit', 'credit', 'balance', 'cheque', 'chq', 'ref', 'date', 'running', 'closing', 'available', 'dr', 'cr', 'amount']);
const PREFIXES = new Set(['transaction', 'txn', 'tran', 'trans', 'value', 'posting', 'post', 'running', 'closing', 'available', 'book', 'entry']);
const norm = (t: string) => t.toLowerCase().replace(/[^a-z]/g, '');

/** Split a phrase like "Debit Credit" that merged two labels because the columns were tight. */
function splitPhrase(p: Phrase, words: Cell[]): Phrase[] {
  const ws = words.filter((w) => w.x0 >= p.x0 - 0.5 && w.x1 <= p.x1 + 0.5);
  if (ws.length < 2) return [p];
  const out: Phrase[] = [];
  let cur: Cell[] = [];
  const flush = () => {
    if (cur.length) out.push({ text: cur.map((x) => x.text).join(' '), x0: cur[0].x0, x1: cur[cur.length - 1].x1 });
    cur = [];
  };
  for (const w of ws) {
    if (cur.length) {
      const prev = cur.map((x) => x.text).join(' ');
      const prevOnlyPrefix = cur.every((x) => PREFIXES.has(norm(x.text)));
      const amountAfterLabel = norm(w.text) === 'amount' && /withdrawal|deposit|debit|credit|\bdr\b|\bcr\b/i.test(prev);
      if (STARTERS.has(norm(w.text)) && classifyLabel(prev) && !prevOnlyPrefix && !/\/$/.test(prev) && !amountAfterLabel) flush();
    }
    cur.push(w);
  }
  flush();
  return out;
}

function columnsFrom(lines: WordLine[]): Column[] {
  // Merge stacked header lines by horizontal overlap.
  let groups: Phrase[] = [];
  for (const line of lines) {
    for (const ph of phrasesOf(line).flatMap((p) => splitPhrase(p, line.words))) {
      const g = groups.find((x) => Math.min(x.x1, ph.x1) - Math.max(x.x0, ph.x0) > Math.min(x.x1 - x.x0, ph.x1 - ph.x0) * 0.3);
      if (g) {
        g.text += ' ' + ph.text;
        g.x0 = Math.min(g.x0, ph.x0);
        g.x1 = Math.max(g.x1, ph.x1);
      } else groups.push({ ...ph });
    }
  }
  groups = groups.sort((a, c) => a.x0 - c.x0);
  const cols: Column[] = groups.map((g) => ({ kind: classifyLabel(g.text) ?? 'other', label: g.text, x0: g.x0, x1: g.x1 }));
  // Two date columns without a "value" word: the first is the txn date.
  const dates = cols.filter((c) => c.kind === 'date');
  if (dates.length > 1) dates.slice(1).forEach((c) => (c.kind = 'valueDate'));
  // A single "amount" column next to debit/credit is unusual; keep as is.
  return cols;
}

function headerScore(line: WordLine): number {
  const kinds = new Set<ColKind>();
  for (const p of phrasesOf(line).flatMap((p) => splitPhrase(p, line.words))) {
    const k = classifyLabel(p.text);
    if (k && k !== 'other') kinds.add(k);
  }
  // Header text is short words, not money or dates.
  if (line.cells.some((c) => looksLikeMoney(c.text) || parseDate(c.text))) return 0;
  return kinds.size;
}

function isHeaderAt(lines: WordLine[], i: number): { cols: Column[]; span: number } | null {
  const l = lines[i];
  const s1 = headerScore(l);
  if (s1 < 2) return null;
  // Possibly a 2- or 3-line header.
  const block = [l];
  for (let j = i + 1; j < Math.min(lines.length, i + 3); j++) {
    const n = lines[j];
    if (n.page !== l.page || n.y - block[block.length - 1].y > l.h * 2.2) break;
    if (n.cells.some((c) => looksLikeMoney(c.text) || parseDate(c.text) || /\d{2,}/.test(c.text))) break;
    if (n.cells.length > 0 && n.cells.every((c) => classifyLabel(c.text) !== null || /^[(\[]?(inr|₹|rs\.?|amt\.?|no\.?|amount|dt\.?|date)[)\]]?\.?$/i.test(c.text) || c.text.length <= 12)) block.push(n);
    else break;
  }
  const cols = columnsFrom(block);
  const kinds = new Set(cols.map((c) => c.kind));
  const hasDate = kinds.has('date') || kinds.has('valueDate');
  const hasMoney = kinds.has('balance') || kinds.has('debit') || kinds.has('credit') || kinds.has('amount');
  if (!hasDate || !hasMoney || kinds.size < 3) return null;
  return { cols, span: block.length };
}

/* --------------------------------------------------------------- assignment */

/** Widen header spans to cover the space between columns, so data words land somewhere sensible. */
function widen(cols: Column[], pageRight: number): Column[] {
  const s = [...cols].sort((a, c) => a.x0 - c.x0);
  return s.map((c, i) => {
    const prev = s[i - 1];
    const next = s[i + 1];
    return {
      ...c,
      x0: prev ? (prev.x1 + c.x0) / 2 : Math.min(c.x0, 0),
      x1: next ? (c.x1 + next.x0) / 2 : Math.max(c.x1, pageRight),
    };
  });
}

/**
 * Data-driven column boundaries: find vertical whitespace "rivers" in the rows
 * under a header and place each boundary in the widest river between two
 * header labels. Handles left-aligned text and right-aligned amounts alike.
 */
function refineColumns(cols: Column[], dataLines: WordLine[], pageRight: number): Column[] {
  const s = [...cols].sort((a, c) => a.x0 - c.x0);
  if (dataLines.length < 2) return widen(s, pageRight);
  const W = Math.ceil(Math.max(pageRight, ...s.map((c) => c.x1))) + 2;
  const cover = new Uint16Array(W + 1);
  for (const l of dataLines) {
    const seen = new Uint8Array(W + 1);
    for (const w of l.words) for (let x = Math.max(0, Math.floor(w.x0)); x <= Math.min(W, Math.ceil(w.x1)); x++) seen[x] = 1;
    for (let x = 0; x <= W; x++) cover[x] += seen[x];
  }
  const thr = Math.max(1, Math.floor(dataLines.length * 0.03));
  const gaps: { a: number; b: number }[] = [];
  let start = -1;
  for (let x = 0; x <= W; x++) {
    if (cover[x] <= thr) {
      if (start < 0) start = x;
    } else if (start >= 0) {
      gaps.push({ a: start, b: x - 1 });
      start = -1;
    }
  }
  if (start >= 0) gaps.push({ a: start, b: W });
  const centre = (c: Column) => (c.x0 + c.x1) / 2;
  const bounds: number[] = [];
  for (let i = 0; i < s.length - 1; i++) {
    const lo = centre(s[i]);
    const hi = centre(s[i + 1]);
    const cands = gaps.filter((g) => (g.a + g.b) / 2 > lo && (g.a + g.b) / 2 < hi);
    if (cands.length) {
      const g = cands.reduce((m, c) => (c.b - c.a > m.b - m.a ? c : m));
      bounds.push((g.a + g.b) / 2);
    } else bounds.push((s[i].x1 + s[i + 1].x0) / 2);
  }
  return s.map((c, i) => ({ ...c, x0: i ? bounds[i - 1] : -1e4, x1: i < s.length - 1 ? bounds[i] : 1e5 }));
}

function assignByBounds(words: Cell[], cols: Column[]): Map<ColKind | number, string> {
  const buckets: string[][] = cols.map(() => []);
  for (const w of words) {
    const cx = (w.x0 + w.x1) / 2;
    let i = cols.findIndex((c) => cx >= c.x0 && cx < c.x1);
    if (i < 0) i = cx < cols[0].x0 ? 0 : cols.length - 1;
    buckets[i].push(w.text);
  }
  const out = new Map<ColKind | number, string>();
  cols.forEach((c, i) => {
    const t = buckets[i].join(' ').trim();
    if (!t) return;
    out.set(i, t);
    out.set(c.kind, out.has(c.kind) ? out.get(c.kind) + ' ' + t : t);
  });
  return out;
}

const STOP =/\b(page \d+( of \d+)?|statement summary|grand total|end of statement|computer generated|system generated|abbreviations|carried forward|brought forward|this is a|call us|customer care|registered office|toll free|generated on|disclaimer|important information|for any (queries|query))\b/i;
/** "Your Opening Balance on 01-10-26: 29438.82" and similar, anywhere in the line. */
const SUMMARY_ANY = /(opening|closing)\s*(null)?\s*bal(ance)?\b/i;
const SUMMARY = /^(opening|closing|total|sub ?total|b\/f|c\/f)\b/i;

/* ------------------------------------------------------------------ parsing */

interface Draft {
  t: Transaction;
  lastY: number;
  firstY: number;
  page: number;
  raw: { debit?: string; credit?: string; amount?: string; drcr?: string; balance?: string };
}

/** Pick the money-looking token out of a cell (drops stray ref digits, "Cr" split off, etc.). */
function moneyOf(text: string | undefined): string | undefined {
  if (!text) return undefined;
  const { nums } = splitMoneyTail(text);
  const real = nums.filter((n) => n !== '-');
  if (real.length) return real[real.length - 1];
  const all = text.split(/\s+/);
  for (let k = all.length - 1; k >= 0; k--) {
    if (looksLikeMoney(all[k])) return all[k] + (/^(cr|dr)\.?$/i.test(all[k + 1] ?? '') ? all[k + 1] : '');
  }
  const toks = all.filter((t) => isAmount(t));
  return toks.length === 1 && text.trim().split(/\s+/).length === 1 ? toks[0] : undefined;
}

function finish(d: Draft): Transaction {
  const r = { ...d.raw, debit: moneyOf(d.raw.debit), credit: moneyOf(d.raw.credit), amount: moneyOf(d.raw.amount), balance: moneyOf(d.raw.balance) };
  const t = d.t;
  const deb = r.debit ? parseAmount(r.debit) : null;
  const cre = r.credit ? parseAmount(r.credit) : null;
  t.debit = deb && deb.value !== 0 ? Math.abs(deb.value) : null;
  t.credit = cre && cre.value !== 0 ? Math.abs(cre.value) : null;
  if (r.amount && t.debit == null && t.credit == null) {
    const a = parseAmount(r.amount);
    if (a) {
      const ind = (r.drcr ?? '').toLowerCase();
      const isDr = a.sign === 'dr' || /\bd(r|ebit)?\b/.test(ind) || a.value < 0;
      const isCr = a.sign === 'cr' || /\bc(r|redit)?\b/.test(ind);
      if (isDr && !isCr) t.debit = Math.abs(a.value);
      else if (isCr) t.credit = Math.abs(a.value);
      else (t as Transaction & { _unsigned?: number })._unsigned = Math.abs(a.value);
    }
  }
  if (r.balance) {
    const b = parseAmount(r.balance);
    if (b) t.balance = b.sign === 'dr' ? -Math.abs(b.value) : b.value;
  }
  t.description = t.description.replace(/\s+/g, ' ').trim();
  if (t.ref) t.ref = t.ref.replace(/\s+/g, ' ').trim();
  if (t.ref && /^[-–—.]*$/.test(t.ref)) t.ref = undefined;
  return t;
}

function splitMoneyTail(text: string): { head: string; nums: string[] } {
  const toks = text.split(/\s+/);
  const nums: string[] = [];
  while (toks.length) {
    let last = toks[toks.length - 1];
    // "1,234.00 Cr" split across tokens
    if (/^(cr|dr)\.?$/i.test(last) && toks.length > 1 && looksLikeMoney(toks[toks.length - 2])) {
      last = toks[toks.length - 2] + last;
      toks.splice(-2, 2);
      nums.unshift(last);
      continue;
    }
    if (looksLikeMoney(last) || last === '-') {
      nums.unshift(toks.pop()!);
    } else break;
  }
  return { head: toks.join(' '), nums };
}

/** Fallback for statements without a detectable header row. */
function parseHeaderless(lines: WordLine[]): Draft[] {
  const drafts: Draft[] = [];
  let cur: Draft | null = null;
  for (const l of lines) {
    const text = l.cells.map((c) => c.text).join(' ');
    if (STOP.test(text)) continue;
    const ld = leadingDate(text);
    if (ld) {
      const { head, nums } = splitMoneyTail(ld.rest);
      if (nums.length >= 1) {
        let rest = head;
        const vd = leadingDate(rest);
        let valueDate: string | undefined;
        if (vd) {
          valueDate = vd.date;
          rest = vd.rest;
        }
        const money = nums.filter((n) => n !== '-');
        const balance = money.length >= 2 ? money[money.length - 1] : undefined;
        const amount = money.length >= 2 ? money[money.length - 2] : money[0];
        cur = {
          t: { date: ld.date, valueDate, description: rest, debit: null, credit: null, balance: null, page: l.page },
          lastY: l.y,
          firstY: l.y,
          page: l.page,
          raw: { amount, balance },
        };
        drafts.push(cur);
        continue;
      }
    }
    if (cur && l.page === cur.page && l.y - cur.lastY < l.h * 3 && !SUMMARY.test(text)) {
      cur.t.description += ' ' + text;
      cur.lastY = l.y;
    } else cur = null;
  }
  return drafts;
}

function parseTables(lines: WordLine[], pageRight: Map<number, number>): { drafts: Draft[]; cols: Column[] | null; opening: number | null } {
  const drafts: Draft[] = [];
  let cols: Column[] | null = null;
  let wide: Column[] | null = null;
  let firstCols: Column[] | null = null;
  let cur: Draft | null = null;
  let pending: { l: WordLine; vals: Map<ColKind | number, string> }[] = [];
  let opening: number | null = null;
  let page = 0;
  let inTable = false;

  const flushPendingTo = (d: Draft | null) => {
    if (d) for (const p of pending) appendTo(d, p.l, p.vals);
    pending = [];
  };
  const appendTo = (d: Draft, l: WordLine, vals: Map<ColKind | number, string>) => {
    const desc = vals.get('description') ?? vals.get('other');
    if (desc) d.t.description += ' ' + desc;
    const ref = vals.get('ref');
    if (ref) d.t.ref = (d.t.ref ? d.t.ref + ' ' : '') + ref;
    // amounts occasionally sit on a continuation line (vertically centred rows)
    for (const k of ['debit', 'credit', 'amount', 'drcr', 'balance'] as const) {
      const v = vals.get(k);
      if (v && !d.raw[k]) d.raw[k] = v;
    }
    d.lastY = Math.max(d.lastY, l.y);
    d.firstY = Math.min(d.firstY, l.y);
  };

  for (let i = 0; i < lines.length; i++) {
    const l = lines[i];
    if (l.page !== page) {
      // new page: flush continuation lines into the last row; tables restart after header
      flushPendingTo(cur);
      page = l.page;
      inTable = !!cols; // continue with previous columns if page has no header
      cur = null;
    }
    const hdr = isHeaderAt(lines, i);
    if (hdr) {
      flushPendingTo(cur);
      cols = hdr.cols;
      firstCols ??= cols;
      const data: WordLine[] = [];
      for (let j = i + hdr.span; j < lines.length && lines[j].page === l.page; j++) {
        if (isHeaderAt(lines, j)) break;
        if (STOP.test(lines[j].text) || SUMMARY.test(lines[j].cells[0]?.text ?? '')) continue;
        data.push(lines[j]);
      }
      wide = refineColumns(cols, data, pageRight.get(l.page) ?? 600);
      inTable = true;
      cur = null;
      i += hdr.span - 1;
      continue;
    }
    if (!inTable || !wide || !cols) continue;
    const text = l.text;
    if (STOP.test(text)) {
      flushPendingTo(cur);
      cur = null;
      continue;
    }
    const vals = assignByBounds(l.words, wide);
    const dateText = vals.get('date') ?? (cols.some((c) => c.kind === 'date') ? undefined : vals.get('valueDate'));
    let date = dateText ? parseDate(dateText) ?? leadingDate(dateText)?.date ?? null : null;
    if (!date) {
      // date may be spilled into the description column on tight layouts
      const ld = leadingDate(l.cells[0]?.text ?? '');
      if (ld && (vals.get('balance') || vals.get('debit') || vals.get('credit') || vals.get('amount'))) date = ld.date;
    }

    if (!date && (SUMMARY.test(l.text.trim()) || SUMMARY.test((vals.get('description') ?? '').trim()) || SUMMARY_ANY.test(l.text))) {
      if (/opening/i.test(text)) {
        const { nums } = splitMoneyTail(text);
        const a = nums.length ? parseAmount(nums[nums.length - 1]) : null;
        if (a) opening = a.sign === 'dr' ? -a.value : a.value;
      }
      flushPendingTo(cur);
      cur = null;
      continue;
    }

    if (date) {
      const hasMoney = ['debit', 'credit', 'amount', 'balance'].some((k) => {
        const v = vals.get(k as ColKind);
        return v && splitMoneyTail(v).nums.length > 0;
      });
      if (!hasMoney && !vals.get('description')) {
        // a lone date line with nothing else — treat as start anyway, amounts may follow
      }
      // Decide where buffered continuation lines belong (rows with centred date).
      if (pending.length && cur) {
        // split the run of continuation lines at the largest vertical gap
        const ys = [cur.lastY, ...pending.map((p) => p.l.y), l.y];
        const gaps = ys.slice(1).map((y, k) => y - ys[k]);
        const max = Math.max(...gaps);
        const min = Math.min(...gaps);
        let cut = pending.length; // default: all belong to the previous row
        if (max - min > l.h * 0.25) cut = gaps.lastIndexOf(max);
        const prevRow = cur;
        pending.slice(0, cut).forEach((p) => appendTo(prevRow, p.l, p.vals));
        pending = pending.slice(cut);
      }
      const valueDateText = vals.get('valueDate');
      const d: Draft = {
        t: {
          date,
          valueDate: valueDateText ? parseDate(valueDateText) ?? undefined : undefined,
          description: '',
          ref: undefined,
          debit: null,
          credit: null,
          balance: null,
          page: l.page,
        },
        lastY: l.y,
        firstY: l.y,
        page: l.page,
        raw: {},
      };
      for (const p of pending) appendTo(d, p.l, p.vals);
      pending = [];
      const desc = vals.get('description') ?? '';
      const leftover = !vals.get('date') && dateText === undefined ? (leadingDate(desc)?.rest ?? desc) : desc;
      d.t.description = (d.t.description + ' ' + leftover).trim();
      d.t.ref = vals.get('ref');
      for (const k of ['debit', 'credit', 'amount', 'drcr', 'balance'] as const) {
        const v = vals.get(k);
        if (v) d.raw[k] = v;
      }
      drafts.push(d);
      cur = d;
      continue;
    }

    // continuation line
    const anchor = cur;
    const lastY = pending.length ? pending[pending.length - 1].l.y : anchor?.lastY ?? 0;
    if (anchor && l.y - lastY < l.h * 4) pending.push({ l, vals });
    else if (!anchor) {
      // lines between a header and the first row: belong to that row (centred layout)
      pending.push({ l, vals });
    } else {
      flushPendingTo(cur);
      cur = null;
    }
  }
  flushPendingTo(cur);
  return { drafts, cols: firstCols, opening };
}

/* ------------------------------------------------------------- validation */

function reconcile(txns: Transaction[], opening: number | null): { ratio: number | null; reversed: boolean } {
  const withBal = txns.filter((t) => t.balance != null);
  if (withBal.length < 2) return { ratio: null, reversed: false };
  const score = (list: Transaction[], open: number | null) => {
    let ok = 0;
    let n = 0;
    let prev = open;
    for (const t of list) {
      if (t.balance == null) continue;
      if (prev != null) {
        n++;
        const exp = round2(prev - (t.debit ?? 0) + (t.credit ?? 0));
        if (Math.abs(exp - t.balance) < 0.011) ok++;
      }
      prev = t.balance;
    }
    return n ? ok / n : 0;
  };
  const fwd = score(txns, opening);
  const rev = score([...txns].reverse(), null);
  return rev > fwd + 0.2 ? { ratio: rev, reversed: true } : { ratio: fwd, reversed: false };
}

/** Use running balance to fill or correct debit/credit where the PDF was ambiguous. */
function inferFromBalance(txns: (Transaction & { _unsigned?: number })[], opening: number | null, reversed: boolean) {
  const order = reversed ? [...txns].reverse() : txns;
  let prev = opening;
  for (const t of order) {
    if (t.balance != null && prev != null) {
      const diff = round2(t.balance - prev);
      const amt = t._unsigned ?? null;
      if (t.debit == null && t.credit == null) {
        if (amt != null) {
          if (diff < 0) t.debit = amt;
          else t.credit = amt;
        } else if (diff !== 0) {
          if (diff < 0) t.debit = -diff;
          else t.credit = diff;
        }
      } else {
        // swapped columns on this row?
        const exp = round2(prev - (t.debit ?? 0) + (t.credit ?? 0));
        const sw = round2(prev - (t.credit ?? 0) + (t.debit ?? 0));
        if (Math.abs(exp - t.balance) > 0.011 && Math.abs(sw - t.balance) < 0.011) {
          [t.debit, t.credit] = [t.credit, t.debit];
        }
      }
    } else if (t._unsigned != null && t.debit == null && t.credit == null) {
      t.debit = t._unsigned; // best guess without balance context
    }
    delete t._unsigned;
    if (t.balance != null) prev = t.balance;
  }
}

/* -------------------------------------------------------------------- meta */

function findMeta(text: string, txns: Transaction[]): StatementMeta {
  const { bank, ifsc } = detectBank(text);
  const acc = text.match(/(?:a\/c|acc(?:oun)?t|account)\s*(?:no\.?|number|num|#)?\s*[:.\-]?\s*([0-9Xx*]{2}[0-9Xx* -]{4,22}[0-9Xx*])/i);
  const dateTok = String.raw`(\d{1,2}[\/\-. ][A-Za-z0-9]{2,9}[\/\-. ]\d{2,4})`;
  const per = text.match(new RegExp(String.raw`(?:from|period|between)[^0-9]{0,30}` + dateTok + String.raw`\s*(?:to|till|until|-|–)\s*` + dateTok, 'i'));
  const dates = txns.map((t) => t.date).sort();
  return {
    bank: bank?.name ?? null,
    bankCode: bank?.code ?? null,
    accountNumber: acc ? acc[1].replace(/\s+/g, '') : null,
    ifsc,
    periodFrom: (per && parseDate(per[1])) || dates[0] || null,
    periodTo: (per && parseDate(per[2])) || dates[dates.length - 1] || null,
  };
}

/* ------------------------------------------------------------ OCR repair */

/**
 * OCR sometimes misreads one digit. The running balance lets us fix it:
 * - balance misread: the next row still follows from the expected balance;
 * - amount misread: the next row follows from the printed balance, so the
 *   amount must be the difference.
 */
/** OCR typos change one or two digits; a bigger change means our guess is wrong. */
function digitClose(a: number | null, b: number): boolean {
  if (a == null) return true;
  const x = Math.abs(a).toFixed(2).replace('.', '');
  const y = Math.abs(b).toFixed(2).replace('.', '');
  return editDistance(x, y) <= 2;
}

function repairWithBalances(txns: Transaction[], opening: number | null, reversed: boolean): number {
  const order = reversed ? [...txns].reverse() : txns;
  let fixed = 0;
  let prev = reversed ? null : opening;
  const ok = (p: number, t: Transaction, bal: number) => Math.abs(round2(p - (t.debit ?? 0) + (t.credit ?? 0)) - bal) < 0.011;
  // the next row that has a balance confirms (or not) the current one
  const confirms = (i: number, bal: number) => {
    const next = order[i + 1];
    if (!next) return true;
    if (next.balance == null) return false;
    return ok(bal, next, next.balance) || ok(bal, { ...next, debit: next.credit, credit: next.debit }, next.balance);
  };
  for (let i = 0; i < order.length; i++) {
    const t = order[i];
    if (prev == null) {
      if (t.balance != null) prev = t.balance;
      continue;
    }
    // amount landed in the wrong column
    if (t.balance != null && !ok(prev, t, t.balance) && ok(prev, { ...t, debit: t.credit, credit: t.debit }, t.balance)) {
      [t.debit, t.credit] = [t.credit, t.debit];
      fixed++;
    }
    const expected = round2(prev - (t.debit ?? 0) + (t.credit ?? 0));
    if (t.balance == null) {
      // balance not read: take the computed one if the next row agrees
      if ((t.debit != null || t.credit != null) && confirms(i, expected)) {
        t.balance = expected;
        fixed++;
      }
    } else if (!ok(prev, t, t.balance)) {
      if (confirms(i, expected) && !confirms(i, t.balance) && digitClose(t.balance, expected)) {
        t.balance = expected; // balance misread by a digit or two
        fixed++;
      } else if (confirms(i, t.balance)) {
        const diff = round2(t.balance - prev); // amount misread
        if (diff < 0 && digitClose(t.debit ?? t.credit, -diff)) {
          t.debit = -diff;
          t.credit = null;
          fixed++;
        } else if (diff > 0 && digitClose(t.credit ?? t.debit, diff)) {
          t.credit = diff;
          t.debit = null;
          fixed++;
        }
      }
    }
    prev = t.balance ?? expected;
  }
  return fixed;
}

/* -------------------------------------------------------------------- main */

export interface ParseOptions {
  /** Recognise text on image-only pages. Returns items in PDF units. */
  ocr?: (pages: number[]) => Promise<RawItem[]>;
  /** OCR every page even if it has a text layer (used for accuracy tests). */
  forceOcr?: boolean;
}

/** Pages with almost no text layer are scans. */
function scannedPages(items: RawItem[], numPages: number): number[] {
  const count = new Map<number, number>();
  for (const it of items) count.set(it.page, (count.get(it.page) ?? 0) + it.str.length);
  const out: number[] = [];
  for (let p = 1; p <= numPages; p++) if ((count.get(p) ?? 0) < 40) out.push(p);
  return out;
}

export async function parseStatement(doc: PdfDocLike, opts: ParseOptions = {}): Promise<ParseResult> {
  const t0 = performance.now();
  let items = await extractItems(doc);
  const warnings: string[] = [];
  const scanned = opts.forceOcr ? Array.from({ length: doc.numPages }, (_, i) => i + 1) : scannedPages(items, doc.numPages);
  let usedOcr = false;
  if (scanned.length && opts.ocr) {
    const ocrItems = await opts.ocr(scanned);
    const skip = new Set(scanned);
    items = [...items.filter((it) => !skip.has(it.page)), ...ocrItems];
    usedOcr = true;
    warnings.push('ocr');
  }
  if (items.length === 0 || (!usedOcr && scanned.length === doc.numPages)) {
    return {
      meta: { bank: null, bankCode: null, accountNumber: null, ifsc: null, periodFrom: null, periodTo: null },
      transactions: [],
      columns: [],
      pages: doc.numPages,
      balanceCheck: null,
      warnings: ['scanned'],
      totals: { debit: 0, credit: 0, opening: null, closing: null },
      ms: performance.now() - t0,
    };
  }
  const result = parseItems(items, doc.numPages, warnings, usedOcr);
  result.ms = performance.now() - t0;
  return result;
}

export function parseItems(items: RawItem[], numPages: number, warnings: string[] = [], usedOcr = false): ParseResult {
  const t0 = performance.now();
  const pageRight = new Map<number, number>();
  for (const it of items) pageRight.set(it.page, Math.max(pageRight.get(it.page) ?? 0, it.x + it.w));
  const lines = buildLines(items);
  let { drafts, cols, opening } = parseTables(lines, pageRight);
  if (drafts.length < 2) {
    const alt = parseHeaderless(lines);
    if (alt.length > drafts.length) {
      drafts = alt;
      cols = null;
    }
  }
  const txns = drafts.map(finish).filter((t) => t.debit != null || t.credit != null || t.balance != null || (t as { _unsigned?: number })._unsigned != null);

  const fullText = lines.map((l) => l.text).join('\n');
  if (opening == null) {
    const om = fullText.match(/opening\s*bal(?:ance)?[^0-9\-(]{0,25}(\(?-?[\d,]+\.\d{1,2}\)?\s*(?:cr|dr)?)/i);
    const oa = om ? parseAmount(om[1]) : null;
    if (oa) opening = oa.sign === 'dr' ? -Math.abs(oa.value) : oa.value;
  }
  const pre = reconcile(txns, opening);
  inferFromBalance(txns, pre.reversed ? null : opening, pre.reversed);
  if (usedOcr) {
    const fixed = repairWithBalances(txns, opening, pre.reversed);
    if (fixed) warnings.push(`ocr-repaired:${fixed}`);
  }
  const check = reconcile(txns, pre.reversed ? null : opening);
  if (check.ratio != null && check.ratio < 0.9) warnings.push('balance-mismatch');
  if (check.reversed) warnings.push('newest-first');
  if (!txns.length) warnings.push('no-rows');

  const meta = findMeta(fullText, txns);
  const chrono = check.reversed ? [...txns].reverse() : txns;
  const first = chrono[0];
  const last = chrono[chrono.length - 1];
  const openingBal = opening ?? (first && first.balance != null ? round2(first.balance + (first.debit ?? 0) - (first.credit ?? 0)) : null);

  return {
    meta,
    transactions: txns,
    columns: cols ? cols.map((c) => c.kind) : ['date', 'description', 'amount', 'balance'],
    pages: numPages,
    balanceCheck: check.ratio,
    warnings,
    totals: {
      debit: round2(txns.reduce((s, t) => s + (t.debit ?? 0), 0)),
      credit: round2(txns.reduce((s, t) => s + (t.credit ?? 0), 0)),
      opening: openingBal,
      closing: last?.balance ?? null,
    },
    ms: performance.now() - t0,
  };
}

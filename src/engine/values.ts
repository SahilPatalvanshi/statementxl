const MONTHS: Record<string, number> = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6, jul: 7, aug: 8, sep: 9, sept: 9, oct: 10, nov: 11, dec: 12,
};

const pad = (n: number) => String(n).padStart(2, '0');

function iso(y: number, m: number, d: number): string | null {
  if (y < 100) y += y >= 70 ? 1900 : 2000;
  if (m < 1 || m > 12 || d < 1 || d > 31 || y < 1990 || y > 2100) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCMonth() !== m - 1) return null;
  return `${y}-${pad(m)}-${pad(d)}`;
}

// dd/mm/yyyy, dd-mm-yy, dd.mm.yyyy
const NUMERIC = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{2}|\d{4})$/;
// yyyy-mm-dd
const ISO_RE = /^(\d{4})[/\-.](\d{1,2})[/\-.](\d{1,2})$/;
// 01-Apr-2024, 01 Apr 24, 01-APR-2024, 1 April 2024, 01Apr2024
const NAMED = /^(\d{1,2})[\s\-/.,]*([A-Za-z]{3,9})[\s\-/.,']*(\d{2}|\d{4})$/;
// Apr 01, 2024
const NAMED_US = /^([A-Za-z]{3,9})[\s\-.]*(\d{1,2}),?[\s\-.]*(\d{4})$/;

/** Parse a date written any common Indian-bank way. Returns ISO or null. */
export function parseDate(raw: string): string | null {
  const s = raw.trim().replace(/\s+/g, ' ');
  if (s.length < 6 || s.length > 20) return null;
  let m = s.match(NUMERIC);
  if (m) return iso(+m[3], +m[2], +m[1]);
  m = s.match(ISO_RE);
  if (m) return iso(+m[1], +m[2], +m[3]);
  m = s.match(NAMED);
  if (m) {
    const mon = MONTHS[m[2].toLowerCase().slice(0, 3)];
    if (mon) return iso(+m[3], mon, +m[1]);
  }
  m = s.match(NAMED_US);
  if (m) {
    const mon = MONTHS[m[1].toLowerCase().slice(0, 3)];
    if (mon) return iso(+m[3], mon, +m[2]);
  }
  return null;
}

/** Find a date at the very start of a string (for lines like "01/04/2024 UPI/..."). */
export function leadingDate(s: string): { date: string; rest: string } | null {
  const t = s.trim();
  const candidates = [
    /^(\d{1,2}[/\-.]\d{1,2}[/\-.]\d{2,4})/,
    /^(\d{4}-\d{2}-\d{2})/,
    /^(\d{1,2}[\s\-/]?[A-Za-z]{3,9}[\s\-/,']?\d{2,4})/,
  ];
  for (const re of candidates) {
    const m = t.match(re);
    if (m) {
      const d = parseDate(m[1]);
      if (d) return { date: d, rest: t.slice(m[1].length).trim() };
    }
  }
  return null;
}

const AMOUNT_RE = /^\(?-?(?:₹|rs\.?|inr)?\s*-?\d{1,3}(?:,\d{2,3})*(?:\.\d{1,2})?\)?\s*(?:cr|dr|cr\.|dr\.)?$|^\(?-?(?:₹|rs\.?|inr)?\s*-?\d+(?:\.\d{1,2})?\)?\s*(?:cr|dr|cr\.|dr\.)?$/i;

export function isAmount(raw: string): boolean {
  const s = raw.trim().replace(/\s+/g, ' ');
  if (!s || !/\d/.test(s)) return false;
  return AMOUNT_RE.test(s);
}

/** Amounts must look like money: decimals or Indian grouping. Guards against ref numbers. */
export function looksLikeMoney(raw: string): boolean {
  const s = raw.trim();
  return isAmount(s) && (/\.\d{2}\b/.test(s) || /\d,\d{2,3}/.test(s));
}

export interface Amount {
  value: number;
  sign: 'cr' | 'dr' | null;
}

export function parseAmount(raw: string): Amount | null {
  let s = raw.trim().toLowerCase().replace(/\s+/g, '');
  if (!s || s === '-' || s === '--' || s === 'nil') return null;
  let sign: Amount['sign'] = null;
  const suf = s.match(/(cr|dr)\.?$/);
  if (suf) {
    sign = suf[1] as 'cr' | 'dr';
    s = s.slice(0, suf.index);
  }
  let neg = false;
  if (s.startsWith('(') && s.endsWith(')')) {
    neg = true;
    s = s.slice(1, -1);
  }
  s = s.replace(/₹|rs\.?|inr/g, '');
  if (s.startsWith('-')) {
    neg = true;
    s = s.slice(1);
  }
  s = s.replace(/,/g, '');
  if (!/^\d+(\.\d+)?$/.test(s)) return null;
  const value = parseFloat(s) * (neg ? -1 : 1);
  return { value, sign };
}

export const round2 = (n: number) => Math.round(n * 100) / 100;

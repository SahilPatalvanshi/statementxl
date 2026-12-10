export interface RawItem {
  str: string;
  x: number; // left, PDF units, origin top-left
  y: number; // baseline from top
  w: number;
  h: number;
  page: number;
}

/** A visually contiguous run of text on one line (a "cell"). */
export interface Cell {
  text: string;
  x0: number;
  x1: number;
  y: number;
  page: number;
}

export interface Line {
  y: number;
  page: number;
  cells: Cell[];
  text: string;
}

export type ColKind =
  | 'date'
  | 'valueDate'
  | 'description'
  | 'ref'
  | 'debit'
  | 'credit'
  | 'amount'
  | 'drcr'
  | 'balance'
  | 'serial'
  | 'other';

export interface Column {
  kind: ColKind;
  label: string;
  x0: number;
  x1: number;
}

export interface Transaction {
  date: string; // ISO yyyy-mm-dd
  valueDate?: string;
  description: string;
  ref?: string;
  debit: number | null;
  credit: number | null;
  balance: number | null;
  page: number;
}

export interface StatementMeta {
  bank: string | null;
  bankCode: string | null;
  accountNumber: string | null;
  ifsc: string | null;
  periodFrom: string | null;
  periodTo: string | null;
}

export interface ParseResult {
  meta: StatementMeta;
  transactions: Transaction[];
  columns: ColKind[];
  pages: number;
  /** share of rows whose running balance reconciles (0..1); null if no balances */
  balanceCheck: number | null;
  warnings: string[];
  totals: { debit: number; credit: number; opening: number | null; closing: number | null };
  ms: number;
}

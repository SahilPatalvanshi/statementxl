import { BANKS, type BankInfo } from '../engine/banks';

export interface BankPage {
  bank: BankInfo;
  /** Name without the "(merged into …)" note */
  fullName: string;
  /** What people type: "SBI", "Axis Bank", "Bank of Baroda" */
  label: string;
  /** "SBI bank statement", "Axis Bank statement" */
  phrase: string;
  path: string;
  mergedInto?: string;
}

const slugify = (s: string) =>
  s
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');

function page(bank: BankInfo): BankPage {
  const merged = bank.name.match(/\(merged into (.+)\)/);
  const fullName = bank.name.replace(/\s*\(merged into .+\)/, '');
  const label = /^[A-Z&]{2,6}$/.test(bank.short) ? bank.short : fullName;
  const phrase = /bank\b/i.test(label) ? `${label} statement` : `${label} bank statement`;
  return { bank, fullName, label, phrase, path: `/${slugify(phrase)}-to-excel`, mergedInto: merged?.[1] };
}

export const BANK_PAGES: BankPage[] = BANKS.map(page);

export const POPULAR = ['SBIN', 'HDFC', 'ICIC', 'UTIB', 'KKBK', 'PUNB', 'BARB', 'CNRB', 'UBIN', 'IDFB', 'INDB', 'YESB'].map(
  (c) => BANK_PAGES.find((p) => p.bank.code === c)!,
);

export function related(p: BankPage, n = 8): BankPage[] {
  const same = BANK_PAGES.filter((x) => x !== p && x.bank.group === p.bank.group && !x.mergedInto);
  const rest = POPULAR.filter((x) => x !== p && !same.includes(x));
  return [...same, ...rest].slice(0, n);
}

/** "a" or "an", by how the word is said: "an SBI", "an HDFC Bank", "a Kotak". */
export function an(word: string): string {
  const first = word.split(/\s/)[0];
  const acronym = /^[A-Z&]{2,}$/.test(first);
  const vowel = acronym ? /^[AEFHILMNORSX]/.test(first) : /^[aeiou]/i.test(first) && !/^(uni|uti|eu|one)/i.test(first);
  return `${vowel ? 'an' : 'a'} ${word}`;
}

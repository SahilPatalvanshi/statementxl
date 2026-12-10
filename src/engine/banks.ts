/**
 * Indian banks, keyed by the 4-letter IFSC prefix (RBI-assigned).
 * Detection uses the IFSC printed on the statement first, then the bank name.
 * The parser itself is layout-driven, so a bank missing here still converts;
 * it is only labelled "Unknown bank".
 */
export interface BankInfo {
  code: string;
  name: string;
  short: string;
  /** extra name patterns (lowercase) to match on the statement */
  names: string[];
  group: 'Public sector' | 'Private sector' | 'Small finance' | 'Payments bank' | 'Foreign' | 'Co-operative & regional';
}

const b = (code: string, name: string, short: string, group: BankInfo['group'], names: string[] = []): BankInfo => ({
  code,
  name,
  short,
  group,
  names: [name.toLowerCase(), ...names],
});

export const BANKS: BankInfo[] = [
  // Public sector
  b('SBIN', 'State Bank of India', 'SBI', 'Public sector', ['sbi ', 'onlinesbi', 'yono']),
  b('PUNB', 'Punjab National Bank', 'PNB', 'Public sector', ['pnb ']),
  b('BARB', 'Bank of Baroda', 'Bank of Baroda', 'Public sector', ['bob ', 'bankofbaroda']),
  b('CNRB', 'Canara Bank', 'Canara', 'Public sector'),
  b('UBIN', 'Union Bank of India', 'Union Bank', 'Public sector'),
  b('BKID', 'Bank of India', 'Bank of India', 'Public sector'),
  b('IDIB', 'Indian Bank', 'Indian Bank', 'Public sector'),
  b('CBIN', 'Central Bank of India', 'Central Bank', 'Public sector'),
  b('IOBA', 'Indian Overseas Bank', 'IOB', 'Public sector'),
  b('UCBA', 'UCO Bank', 'UCO', 'Public sector'),
  b('MAHB', 'Bank of Maharashtra', 'Bank of Maharashtra', 'Public sector'),
  b('PSIB', 'Punjab & Sind Bank', 'Punjab & Sind', 'Public sector', ['punjab and sind bank']),
  // Private sector
  b('HDFC', 'HDFC Bank', 'HDFC', 'Private sector', ['hdfc bank']),
  b('ICIC', 'ICICI Bank', 'ICICI', 'Private sector', ['icici bank']),
  b('UTIB', 'Axis Bank', 'Axis', 'Private sector'),
  b('KKBK', 'Kotak Mahindra Bank', 'Kotak', 'Private sector', ['kotak']),
  b('INDB', 'IndusInd Bank', 'IndusInd', 'Private sector'),
  b('YESB', 'Yes Bank', 'Yes Bank', 'Private sector'),
  b('IDFB', 'IDFC FIRST Bank', 'IDFC FIRST', 'Private sector', ['idfc first', 'idfc bank']),
  b('FDRL', 'Federal Bank', 'Federal', 'Private sector'),
  b('RATN', 'RBL Bank', 'RBL', 'Private sector', ['ratnakar bank']),
  b('IBKL', 'IDBI Bank', 'IDBI', 'Private sector'),
  b('BDBL', 'Bandhan Bank', 'Bandhan', 'Private sector'),
  b('SIBL', 'South Indian Bank', 'South Indian Bank', 'Private sector'),
  b('KVBL', 'Karur Vysya Bank', 'KVB', 'Private sector'),
  b('KARB', 'Karnataka Bank', 'Karnataka Bank', 'Private sector'),
  b('CIUB', 'City Union Bank', 'City Union', 'Private sector'),
  b('TMBL', 'Tamilnad Mercantile Bank', 'TMB', 'Private sector'),
  b('DLXB', 'Dhanlaxmi Bank', 'Dhanlaxmi', 'Private sector', ['dhanalakshmi']),
  b('CSBK', 'CSB Bank', 'CSB', 'Private sector', ['catholic syrian bank']),
  b('JAKA', 'Jammu & Kashmir Bank', 'J&K Bank', 'Private sector', ['j&k bank', 'jammu and kashmir bank']),
  b('NTBL', 'Nainital Bank', 'Nainital Bank', 'Private sector'),
  b('DBSS', 'DBS Bank India', 'DBS', 'Private sector', ['digibank']),
  // Small finance
  b('AUBL', 'AU Small Finance Bank', 'AU SFB', 'Small finance', ['au bank']),
  b('ESFB', 'Equitas Small Finance Bank', 'Equitas', 'Small finance'),
  b('UJVN', 'Ujjivan Small Finance Bank', 'Ujjivan', 'Small finance'),
  b('JSFB', 'Jana Small Finance Bank', 'Jana SFB', 'Small finance'),
  b('SURY', 'Suryoday Small Finance Bank', 'Suryoday', 'Small finance'),
  b('ESMF', 'ESAF Small Finance Bank', 'ESAF', 'Small finance'),
  b('FSFB', 'Fincare Small Finance Bank', 'Fincare', 'Small finance'),
  b('NESF', 'North East Small Finance Bank', 'NESFB', 'Small finance'),
  b('USFB', 'Unity Small Finance Bank', 'Unity', 'Small finance'),
  b('CLBL', 'Capital Small Finance Bank', 'Capital SFB', 'Small finance'),
  b('UTKS', 'Utkarsh Small Finance Bank', 'Utkarsh', 'Small finance'),
  b('SVCB', 'SVC Co-operative Bank', 'SVC Bank', 'Co-operative & regional'),
  // Payments banks
  b('PYTM', 'Paytm Payments Bank', 'Paytm', 'Payments bank'),
  b('AIRP', 'Airtel Payments Bank', 'Airtel', 'Payments bank'),
  b('IPOS', 'India Post Payments Bank', 'IPPB', 'Payments bank'),
  b('FINO', 'Fino Payments Bank', 'Fino', 'Payments bank'),
  b('JIOP', 'Jio Payments Bank', 'Jio', 'Payments bank'),
  b('NSPB', 'NSDL Payments Bank', 'NSDL', 'Payments bank'),
  // Foreign
  b('SCBL', 'Standard Chartered Bank', 'StanChart', 'Foreign'),
  b('HSBC', 'HSBC', 'HSBC', 'Foreign', ['hongkong and shanghai']),
  b('CITI', 'Citibank', 'Citi', 'Foreign'),
  b('DEUT', 'Deutsche Bank', 'Deutsche', 'Foreign'),
  b('BARC', 'Barclays Bank', 'Barclays', 'Foreign'),
  // Co-operative & regional (large ones)
  b('SRCB', 'Saraswat Co-operative Bank', 'Saraswat', 'Co-operative & regional', ['saraswat bank']),
  b('COSB', 'Cosmos Co-operative Bank', 'Cosmos', 'Co-operative & regional', ['cosmos bank']),
  b('ABHY', 'Abhyudaya Co-operative Bank', 'Abhyudaya', 'Co-operative & regional'),
  b('TJSB', 'TJSB Sahakari Bank', 'TJSB', 'Co-operative & regional'),
  b('KCCB', 'Kalupur Commercial Co-operative Bank', 'Kalupur', 'Co-operative & regional'),
  b('GSCB', 'Gujarat State Co-operative Bank', 'GSC Bank', 'Co-operative & regional'),
  b('APGB', 'Andhra Pragathi Grameena Bank', 'APGB', 'Co-operative & regional'),
  b('BKDN', 'Dena Bank (merged into BoB)', 'Dena', 'Public sector'),
  b('VIJB', 'Vijaya Bank (merged into BoB)', 'Vijaya', 'Public sector'),
  b('ORBC', 'Oriental Bank of Commerce (merged into PNB)', 'OBC', 'Public sector'),
  b('UTBI', 'United Bank of India (merged into PNB)', 'United Bank', 'Public sector'),
  b('SYNB', 'Syndicate Bank (merged into Canara)', 'Syndicate', 'Public sector'),
  b('ALLA', 'Allahabad Bank (merged into Indian Bank)', 'Allahabad', 'Public sector'),
  b('ANDB', 'Andhra Bank (merged into Union Bank)', 'Andhra Bank', 'Public sector'),
  b('CORP', 'Corporation Bank (merged into Union Bank)', 'Corporation', 'Public sector'),
  b('LAVB', 'Lakshmi Vilas Bank (merged into DBS)', 'LVB', 'Private sector'),
];

const byCode = new Map(BANKS.map((x) => [x.code, x]));

export function detectBank(text: string): { bank: BankInfo | null; ifsc: string | null } {
  const ifscs = text.toUpperCase().match(/\b[A-Z]{4}0[A-Z0-9]{6}\b/g) ?? [];
  // Most frequent known IFSC wins (UPI narrations can mention other banks' IFSCs).
  const counts = new Map<string, number>();
  for (const code of ifscs) if (byCode.has(code.slice(0, 4))) counts.set(code, (counts.get(code) ?? 0) + 1);
  // Prefer IFSC appearing in the first ~3000 chars (header area).
  const head = text.slice(0, 3000).toUpperCase();
  const headIfsc = [...counts.keys()].find((c) => head.includes(c));
  const best = headIfsc ?? [...counts.entries()].sort((a, c) => c[1] - a[1])[0]?.[0];
  if (best) return { bank: byCode.get(best.slice(0, 4)) ?? null, ifsc: best };

  const lower = text.slice(0, 4000).toLowerCase();
  let hit: BankInfo | null = null;
  let hitPos = Infinity;
  for (const bank of BANKS) {
    for (const n of bank.names) {
      const p = lower.indexOf(n);
      if (p >= 0 && p < hitPos) {
        hit = bank;
        hitPos = p;
      }
    }
  }
  return { bank: hit, ifsc: null };
}

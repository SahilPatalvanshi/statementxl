import { BANK_PAGES, an, type BankPage } from './banks';
import { SITE } from '../site';

export interface QA {
  q: string;
  a: string;
}

const COUNT = BANK_PAGES.filter((p) => !p.mergedInto).length;
export const BANK_COUNT = COUNT;

/** Answers are written to stand alone: search and AI answer engines quote them without the page around them. */
export const HOME_FAQ: QA[] = [
  {
    q: 'How do I convert a bank statement PDF to Excel?',
    a: `Download the statement as a PDF from your net banking or mobile app, open ${SITE.name} and drop the PDF on the page. The converter reads the transaction table in your browser and gives you an Excel (.xlsx) or CSV file in about a second. Nothing is uploaded.`,
  },
  {
    q: 'Is it safe to convert a bank statement online?',
    a: `It depends on where the file goes. Most online converters upload your PDF to their server. ${SITE.name} does not: the conversion runs inside your browser tab, the site has no server that could receive the file, and the page blocks connections to any other website. You can switch off the internet after the page loads and it still works.`,
  },
  {
    q: 'Is there a bank statement converter that does not upload my file?',
    a: `Yes. ${SITE.name} is a no-upload bank statement converter: your PDF is processed on your own device by code running in the browser, and no copy goes to a server. There is also no sign-up, email or phone number to give.`,
  },
  {
    q: 'Can I convert a bank statement to Excel offline?',
    a: `Yes, for PDFs downloaded from net banking. Open ${SITE.name} once, wait a few seconds for the page to load fully, then turn off the internet and convert; Excel and CSV downloads still work. Scanned PDFs also need the text reader (about 7 MB), which downloads the first time you convert one, so stay online for scans.`,
  },
  {
    q: 'What should I check before uploading a bank statement to any website?',
    a: 'A bank statement shows your account number, address, balances, salary and who you pay. Before uploading it anywhere, check whether the file leaves your device, how long it is kept, who can read it and whether it can be deleted. A converter that works with the internet switched off is not sending your file anywhere at that moment.',
  },
  {
    q: 'Which Indian banks are supported?',
    a: `${COUNT}+ Indian banks, including SBI, HDFC Bank, ICICI Bank, Axis Bank, Kotak Mahindra Bank, Punjab National Bank, Bank of Baroda, Canara Bank, Union Bank of India, IDFC FIRST Bank, small finance banks, payments banks, foreign banks and large co-operative banks. The converter reads the table layout itself, so statements from banks not on the list usually work too.`,
  },
  {
    q: 'Can I convert a password-protected bank statement?',
    a: 'Yes. When the PDF is locked, the page asks for the password and unlocks the file inside your browser. The password is never stored or sent anywhere. Banks usually build it from part of your name and date of birth, or your customer ID; the exact rule is in the email that carried the statement.',
  },
  {
    q: 'Does it work with scanned bank statements?',
    a: 'Yes. Scanned or image-only PDFs are read with OCR that runs on your device. It takes a few seconds per page and the first scan downloads the text reader (about 7 MB) once. A clear, straight scan gives the best result; photos taken at an angle are not supported yet.',
  },
  {
    q: 'How accurate is the conversion?',
    a: 'Every row is checked against the running balance printed by the bank: previous balance minus debit plus credit must equal the new balance, and the result tells you how many rows pass. In our tests on 12 bank layouts and a real SBI statement, digital PDFs converted with every amount and date correct. Scanned pages read with OCR kept 100% of amounts on clean scans and 91–100% on poor-quality scans; rows that do not reconcile are highlighted.',
  },
  {
    q: 'What does the Excel file contain?',
    a: 'A Summary sheet with opening balance, money in, money out, closing balance, a month-by-month table and the largest credits and debits, and a Transactions sheet with real Excel dates, amounts in Indian number format, a filter on every column, a totals row and a check mark on every row whose running balance matches.',
  },
  {
    q: 'Is it free?',
    a: `Yes, ${SITE.name} is free with no sign-up and no limit on the number of statements. There is no server doing the work, so each conversion costs nothing to run.`,
  },
  {
    q: 'Does it work on mobile?',
    a: 'Yes. It runs in any modern browser on Android, iPhone, Windows, Mac or Linux. On a phone, open the statement PDF from your downloads or email when the file picker opens.',
  },
  {
    q: 'Can I use the Excel file for ITR, GST or a loan application?',
    a: 'Yes, as a working file: you can filter, total and pivot straight away, or send it to your CA. Keep the original PDF from the bank as the official record, because banks and tax authorities accept only the statement they issued.',
  },
];

export function bankFaq(p: BankPage): QA[] {
  const n = p.label;
  return [
    {
      q: `How do I convert my ${p.phrase} to Excel?`,
      a: `Download the ${p.phrase} as a PDF from ${n}'s net banking or mobile app, then drop it on this page. ${SITE.name} reads the transactions in your browser and gives you an Excel or CSV file in about a second, with nothing uploaded.`,
    },
    {
      q: `Is it safe to convert ${an(p.phrase)} online?`,
      a: `With ${SITE.name}, the ${p.phrase} never leaves your device. The PDF is opened in your browser's memory, the site has no server to receive it, and the page blocks connections to other websites. ${SITE.name} is not affiliated with ${p.fullName}.`,
    },
    {
      q: `My ${p.phrase} PDF is password-protected. Will it work?`,
      a: `Yes. Enter the password when the page asks for it; the PDF is unlocked inside your browser and the password is not stored or sent. The password rule is set by ${n} and is usually explained in the email that carried the statement.`,
    },
    {
      q: `Can I convert a scanned ${p.phrase}?`,
      a: `Yes. Scanned ${n} statements are read with OCR on your device, which takes a few seconds per page. Every amount is checked against the running balance, and rows that do not match are highlighted for you to compare with the PDF.`,
    },
    ...(p.mergedInto
      ? [
          {
            q: `${p.fullName} merged into ${p.mergedInto}. Do old statements still convert?`,
            a: `Yes. Statements issued by ${p.fullName} before the merger are recognised from their IFSC prefix (${p.bank.code}) and bank name, and convert the same way as current ${p.mergedInto} statements.`,
          },
        ]
      : []),
  ];
}

export const steps = (what = 'bank statement') => [
  { name: 'Download the PDF', text: `Download your ${what} as a PDF from net banking or the bank's app. Any date range works.` },
  { name: 'Drop it on the page', text: 'Drop the PDF on the converter or choose it from your files. Enter the password if the bank locked it.' },
  { name: 'Download Excel or CSV', text: 'Check the running-balance result, then download the Excel or CSV file. It is created on your device.' },
];

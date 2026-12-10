# StatementXL: bank statement PDF to Excel, in the browser

Converts Indian bank statement PDFs to Excel/CSV entirely on the user's device.
There is no backend: the site is static files, and a Content-Security-Policy
(`connect-src 'self'`) stops the page from sending data anywhere else.

## Commands

| Command | What it does |
| --- | --- |
| `npm run dev` | Local dev server on http://localhost:5173 |
| `npm run build` | Production build into `dist/`: one pre-rendered HTML file per page, plus sitemap.xml, robots.txt, llms.txt |
| `npm run og` | Redraw `public/og.png`, app icons and `site.webmanifest` |
| `npm run xlsx:samples` | Build the styled Excel file for every synthetic sample into `samples/out/` (or `-- file.pdf [password]`) |
| `npm run samples` | Regenerate synthetic test statements in `samples/synthetic/` |
| `npm run test:parser` | Check the parser against every synthetic layout |
| `npm run test:parser -- path/to/file.pdf [password]` | Print what the parser extracts from any PDF |

Put real statements in `samples/real/`. That folder is git-ignored.

## How the parser works (`src/engine/`)

1. **layout.ts**: pdf.js text items become words, lines and phrases with x/y positions.
2. **parser.ts**: finds the header row by its labels (Date, Narration, Withdrawal, Balance…),
   including 2-line headers, then sets column boundaries from the whitespace gaps in the data
   under it. Rows start at a date. Wrapped narration lines are attached to the nearest row.
3. Debit/credit come from separate columns, an Amount + Dr/Cr column, a Cr/Dr suffix,
   or the change in running balance. Every row is checked against the running balance.
4. **banks.ts**: the bank is identified by IFSC prefix or name (70+ banks). The layout logic is
   generic, so unlisted banks still convert.

## Name, domain and SEO (`src/site.ts`)

Name, domain, contact email and search-console verification codes live in `src/site.ts`.
Change them there and every title, canonical URL, sitemap entry, schema block and the Excel
file follow. Run `npm run og` after changing the name.

- **Pages** (`src/routes.ts`): home, one page per bank (`/sbi-bank-statement-to-excel`, …),
  `/privacy` and a 404. `scripts/prerender.mjs` renders each to static HTML, so Google and AI
  crawlers read the full text without JavaScript; React then hydrates it.
- **Structured data**: WebApplication, Organization, WebSite, FAQPage, HowTo and BreadcrumbList
  as JSON-LD on every page.
- **AI answer engines**: `robots.txt` allows GPTBot, ClaudeBot, PerplexityBot, Google-Extended
  and others; `llms.txt` gives a plain-text summary with every page link.
- **Content** for FAQ answers lives in `src/content/faq.ts`; answers are written to make sense
  when quoted on their own.

## Excel template (`src/lib/export.ts`)

ExcelJS, loaded only after a statement is converted. Summary sheet (balance cards, statement
details, month-by-month table with data bars, largest credits/debits) and Transactions sheet
(frozen header, filters, Indian number format, banded rows, totals row with SUBTOTAL, a Check
column that re-computes the running balance and turns the row red when it does not match).
Totals and the monthly table are formulas with cached values, so they work in Excel, Google
Sheets and LibreOffice.

## Deploy

- **Vercel**: import the repo; framework "Vite". Headers come from `vercel.json`.
- **Netlify**: `netlify.toml` builds it; headers come from `public/_headers`.
- **Cloudflare Pages**: build `npm run build`, output `dist`; headers come from `public/_headers`.

## OCR for scanned PDFs (`src/lib/ocr.ts`)

Pages with no text layer are rendered at ~216 DPI and read by Tesseract compiled to
WebAssembly (tesseract.js, LSTM `best_int` English model, 2.9 MB), in parallel Web Workers.
Engine and model are copied into `public/ocr` by `scripts/copy-ocr.mjs` and served from our
own origin, so OCR also works offline and nothing goes to a CDN. Extras for statements:
dark header bars are inverted, split decimals are re-joined, OCR misspellings of header words
are matched fuzzily, and single-digit misreads are repaired from the running balance
(only when the fix changes at most two digits; otherwise the row is flagged red).

Accuracy test (dev server): open http://localhost:5173/ocr-test.html. It OCRs every sample and
compares with the PDF's own text layer. Put real files in `.env.local` as
`VITE_REAL_SAMPLES=/samples/real/a.pdf,/samples/real/b.pdf`.

## Known limits

- Phone photos taken at an angle are not supported (no deskew/perspective correction yet).
- OCR takes ~3–6 s per page; text PDFs convert in under a second.
- Synthetic samples imitate common layouts; each bank's real PDF still needs a check.

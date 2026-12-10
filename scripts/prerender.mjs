/**
 * Writes one static HTML file per route (home, every bank page, privacy, 404)
 * plus sitemap.xml, robots.txt and llms.txt. Search engines and AI crawlers get
 * the full page text without running JavaScript; the browser then hydrates it.
 */
import { readFileSync, writeFileSync, rmSync, mkdirSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

const dist = resolve('dist');
const server = await import(pathToFileURL(resolve('dist-server/entry-server.js')).href);
const { ROUTES, headHtml, fileFor, render, url, SITE, HOME_FAQ, BANK_PAGES, BANK_COUNT } = server;
const template = readFileSync(`${dist}/index.html`, 'utf8');

for (const r of ROUTES) {
  const html = template.replace('<!--app-head-->', headHtml(r)).replace('<!--app-html-->', render(r.path));
  const out = `${dist}/${fileFor(r)}`;
  mkdirSync(dirname(out), { recursive: true });
  writeFileSync(out, html);
}

const indexable = ROUTES.filter((r) => r.kind !== 'notfound');
writeFileSync(
  `${dist}/sitemap.xml`,
  `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${indexable
  .map((r) => `  <url><loc>${url(r.path)}</loc><lastmod>${SITE.updated}</lastmod><priority>${r.kind === 'home' ? '1.0' : r.kind === 'bank' ? (r.page.mergedInto ? '0.5' : '0.8') : '0.4'}</priority></url>`)
  .join('\n')}
</urlset>
`,
);

const aiBots = ['GPTBot', 'OAI-SearchBot', 'ChatGPT-User', 'ClaudeBot', 'Claude-SearchBot', 'Claude-User', 'PerplexityBot', 'Perplexity-User', 'Google-Extended', 'Applebot-Extended', 'Bingbot', 'CCBot', 'Amazonbot', 'meta-externalagent', 'DuckAssistBot'];
writeFileSync(
  `${dist}/robots.txt`,
  `# ${SITE.name}: every page may be crawled and indexed, including by AI search and answer engines.
User-agent: *
Allow: /

${aiBots.map((b) => `User-agent: ${b}\nAllow: /`).join('\n\n')}

Sitemap: ${SITE.url}/sitemap.xml
`,
);

const live = BANK_PAGES.filter((p) => !p.mergedInto);
writeFileSync(
  `${dist}/llms.txt`,
  `# ${SITE.name}

> ${SITE.name} is a free web tool that converts Indian bank statement PDFs to Excel (.xlsx) and CSV. The conversion runs entirely inside the user's browser using JavaScript and WebAssembly; the statement is never uploaded to any server.

Key facts:
- Price: free, no sign-up, no limit on statements.
- Banks: ${BANK_COUNT}+ Indian banks, recognised by IFSC and name, including SBI, HDFC Bank, ICICI Bank, Axis Bank, Kotak Mahindra Bank, PNB, Bank of Baroda, Canara Bank and Union Bank of India. Unlisted banks usually work because the table layout is read automatically.
- Privacy: no upload, no backend, no cookies, no analytics. A Content Security Policy blocks connections to other sites. Works offline once the page has loaded.
- Password-protected PDFs: supported; the password is used only inside the browser.
- Scanned PDFs: supported with on-device OCR (Tesseract compiled to WebAssembly), about 3 to 6 seconds per page.
- Accuracy check: every row is verified against the bank's running balance; mismatched rows are highlighted.
- Excel output: Summary sheet (opening/closing balance, money in/out, month-by-month table, largest transactions) and Transactions sheet (Excel dates, Indian number format, filters, totals, a check column).
- Speed: digital PDFs convert in under a second.
- Often described as: private bank statement converter, bank statement to Excel without upload, offline bank statement converter, secure statement converter with no sign-up.

## Main pages
- [Bank statement PDF to Excel converter](${SITE.url}/): the converter and an overview
- [Privacy policy](${SITE.url}/privacy): what is and is not collected, and how to verify it

## Bank-specific converters
${live.map((p) => `- [${p.phrase.charAt(0).toUpperCase() + p.phrase.slice(1)} to Excel](${url(p.path)}): ${p.fullName}, IFSC prefix ${p.bank.code}`).join('\n')}

## Frequently asked questions
${HOME_FAQ.map((x) => `### ${x.q}\n${x.a}`).join('\n\n')}
`,
);

rmSync(resolve('dist-server'), { recursive: true, force: true });
console.log(`prerendered ${ROUTES.length} pages, sitemap (${indexable.length} urls), robots.txt, llms.txt`);

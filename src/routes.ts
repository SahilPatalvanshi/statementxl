import { SITE } from './site';
import { BANK_PAGES, an, type BankPage } from './content/banks';
import { HOME_FAQ, bankFaq, steps, BANK_COUNT, type QA } from './content/faq';

export type Route =
  | { kind: 'home'; path: '/'; title: string; description: string }
  | { kind: 'bank'; path: string; title: string; description: string; page: BankPage }
  | { kind: 'privacy'; path: '/privacy'; title: string; description: string }
  | { kind: 'notfound'; path: '/404'; title: string; description: string };

export const ROUTES: Route[] = [
  {
    kind: 'home',
    path: '/',
    title: `Bank Statement PDF to Excel Converter, Free & Private | ${SITE.name}`,
    description: `Convert any Indian bank statement PDF to Excel or CSV for free: SBI, HDFC, ICICI, Axis, Kotak and ${BANK_COUNT}+ banks. Works with password-protected and scanned PDFs. Runs in your browser, nothing is uploaded.`,
  },
  ...BANK_PAGES.map(
    (page): Route => ({
      kind: 'bank',
      path: page.path,
      page,
      title: `${cap(page.phrase)} to Excel Converter (Free, No Upload) | ${SITE.name}`,
      description: `Convert your ${page.phrase} PDF to Excel or CSV in seconds. Free, works with password-protected and scanned ${page.label} statements, and runs in your browser so the file is never uploaded.`,
    }),
  ),
  {
    kind: 'privacy',
    path: '/privacy',
    title: `Privacy Policy | ${SITE.name}`,
    description: `${SITE.name} never sees your bank statement. Read exactly what is and is not collected, how the in-browser converter works and how to check it yourself.`,
  },
  {
    kind: 'notfound',
    path: '/404',
    title: `Page not found | ${SITE.name}`,
    description: 'This page does not exist.',
  },
];

function cap(s: string) {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

export function findRoute(path: string): Route {
  const clean = path.replace(/\/index\.html$|\.html$/, '').replace(/(.)\/$/, '$1') || '/';
  return ROUTES.find((r) => r.path === clean) ?? ROUTES[ROUTES.length - 1];
}

/** Output file for the static build. */
export const fileFor = (r: Route) => (r.path === '/' ? 'index.html' : r.path === '/404' ? '404.html' : r.path.slice(1) + '.html');

export const url = (path: string) => SITE.url + (path === '/' ? '/' : path);

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

/* ---------------- structured data ---------------- */

const ORG = {
  '@type': 'Organization',
  '@id': `${SITE.url}/#org`,
  name: SITE.name,
  url: SITE.url + '/',
  logo: `${SITE.url}/icon-512.png`,
};

const APP = {
  '@type': 'WebApplication',
  '@id': `${SITE.url}/#app`,
  name: SITE.name,
  url: SITE.url + '/',
  applicationCategory: 'FinanceApplication',
  applicationSubCategory: 'Bank statement converter',
  operatingSystem: 'Any (runs in a web browser)',
  browserRequirements: 'Requires a modern browser with JavaScript and WebAssembly',
  inLanguage: 'en-IN',
  isAccessibleForFree: true,
  offers: { '@type': 'Offer', price: '0', priceCurrency: 'INR' },
  featureList: [
    'Converts bank statement PDF to Excel (.xlsx) and CSV',
    `Supports ${BANK_COUNT}+ Indian banks`,
    'Opens password-protected PDFs',
    'Reads scanned statements with on-device OCR',
    'Checks every row against the running balance',
    'Runs entirely in the browser; files are never uploaded',
  ],
  publisher: { '@id': `${SITE.url}/#org` },
};

const faqLd = (items: QA[]) => ({
  '@type': 'FAQPage',
  mainEntity: items.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } })),
});

const howTo = (name: string, what?: string) => ({
  '@type': 'HowTo',
  name,
  totalTime: 'PT1M',
  estimatedCost: { '@type': 'MonetaryAmount', currency: 'INR', value: '0' },
  tool: [{ '@type': 'HowToTool', name: 'A web browser' }],
  step: steps(what).map((s, i) => ({ '@type': 'HowToStep', position: i + 1, name: s.name, text: s.text })),
});

const crumbs = (items: [string, string][]) => ({
  '@type': 'BreadcrumbList',
  itemListElement: items.map(([name, path], i) => ({ '@type': 'ListItem', position: i + 1, name, item: url(path) })),
});

export function jsonLd(r: Route): object {
  const page = {
    '@type': 'WebPage',
    '@id': url(r.path) + '#page',
    url: url(r.path),
    name: r.title,
    description: r.description,
    inLanguage: 'en-IN',
    isPartOf: { '@id': `${SITE.url}/#site` },
    dateModified: SITE.updated,
  };
  const site = { '@type': 'WebSite', '@id': `${SITE.url}/#site`, name: SITE.name, url: SITE.url + '/', inLanguage: 'en-IN', publisher: { '@id': `${SITE.url}/#org` } };
  const graph: object[] = [ORG, site];
  if (r.kind === 'home') graph.push({ ...page, about: { '@id': `${SITE.url}/#app` } }, APP, faqLd(HOME_FAQ), howTo('How to convert a bank statement PDF to Excel'));
  if (r.kind === 'bank') {
    graph.push(
      { ...page, about: { '@type': 'BankOrCreditUnion', name: r.page.fullName, identifier: r.page.bank.code }, mainEntity: { '@id': `${SITE.url}/#app` } },
      APP,
      faqLd(bankFaq(r.page)),
      howTo(`How to convert ${an(r.page.phrase)} to Excel`, r.page.phrase),
      crumbs([['Home', '/'], ['Banks', '/#banks'], [r.page.fullName, r.path]]),
    );
  }
  if (r.kind === 'privacy') graph.push({ ...page, '@type': ['WebPage', 'AboutPage'] }, crumbs([['Home', '/'], ['Privacy policy', '/privacy']]));
  return { '@context': 'https://schema.org', '@graph': graph };
}

/** Everything that goes in <head> for a route (static build). */
export function headHtml(r: Route): string {
  const u = url(r.path);
  const idx = r.kind !== 'notfound';
  const tags = [
    `<title>${esc(r.title)}</title>`,
    `<meta name="description" content="${esc(r.description)}" />`,
    `<meta name="robots" content="${idx ? 'index, follow, max-image-preview:large, max-snippet:-1' : 'noindex'}" />`,
    ...(idx ? [`<link rel="canonical" href="${u}" />`, `<link rel="alternate" hreflang="en-IN" href="${u}" />`, `<link rel="alternate" hreflang="x-default" href="${u}" />`] : []),
    `<meta property="og:type" content="website" />`,
    `<meta property="og:site_name" content="${SITE.name}" />`,
    `<meta property="og:locale" content="${SITE.locale}" />`,
    `<meta property="og:title" content="${esc(r.title.replace(` | ${SITE.name}`, ''))}" />`,
    `<meta property="og:description" content="${esc(r.description)}" />`,
    `<meta property="og:url" content="${u}" />`,
    `<meta property="og:image" content="${SITE.url}/og.png" />`,
    `<meta property="og:image:width" content="1200" />`,
    `<meta property="og:image:height" content="630" />`,
    `<meta property="og:image:alt" content="${SITE.name}: bank statement PDF to Excel, in your browser" />`,
    `<meta name="twitter:card" content="summary_large_image" />`,
    `<meta name="twitter:title" content="${esc(r.title.replace(` | ${SITE.name}`, ''))}" />`,
    `<meta name="twitter:description" content="${esc(r.description)}" />`,
    `<meta name="twitter:image" content="${SITE.url}/og.png" />`,
    `<meta name="geo.region" content="IN" />`,
    `<meta name="geo.placename" content="India" />`,
    ...(SITE.googleVerification ? [`<meta name="google-site-verification" content="${esc(SITE.googleVerification)}" />`] : []),
    ...(SITE.bingVerification ? [`<meta name="msvalidate.01" content="${esc(SITE.bingVerification)}" />`] : []),
    ...(idx ? [`<script type="application/ld+json">${JSON.stringify(jsonLd(r)).replace(/</g, '\\u003c')}</script>`] : []),
  ];
  return tags.join('\n    ');
}

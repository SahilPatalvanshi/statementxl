import { Page } from '../components/Shell';
import { SITE } from '../site';

const updated = new Date(SITE.updated + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });

type Verdict = 'never' | 'none' | 'host' | 'device';
const LEDGER: { what: string; verdict: Verdict; detail: string }[] = [
  { what: 'Your statement PDF', verdict: 'never', detail: "Opened in your browser's memory. Never sent anywhere, and gone when you close the tab." },
  { what: 'The PDF password', verdict: 'never', detail: 'Used once to unlock the file inside your browser. Never stored or sent.' },
  { what: 'Transactions, account number, name', verdict: 'never', detail: 'Shown on your screen and written into the file you download, on your device only.' },
  { what: 'The Excel or CSV you download', verdict: 'device', detail: 'Created on your device and saved wherever your browser saves downloads.' },
  { what: 'Cookies', verdict: 'none', detail: 'We set no cookies of any kind.' },
  { what: 'Analytics and tracking', verdict: 'none', detail: 'No analytics, advertising pixels, session recording or fingerprinting.' },
  { what: 'Text reader for scanned PDFs', verdict: 'device', detail: 'Your browser caches the OCR engine (about 7 MB) after the first scan so the next one is faster. It holds no personal data.' },
  { what: 'Server request logs', verdict: 'host', detail: 'Our host, Vercel, records standard request details such as IP address, browser and page address to keep the site running and secure. These logs never contain your statement.' },
];

const LABEL: Record<Verdict, string> = { never: 'Never collected', none: 'None used', host: 'Host only', device: 'Your device only' };

const TOC = [
  ['short', 'The short version'],
  ['ledger', 'What is collected'],
  ['how', 'How the converter works'],
  ['check', 'Check it yourself'],
  ['storage', 'Cookies and storage'],
  ['hosting', 'Hosting and logs'],
  ['future', 'Ads and new features'],
  ['rights', 'Your rights'],
  ['children', 'Children'],
  ['disclaimer', 'Accuracy and banks'],
  ['changes', 'Changes and contact'],
] as const;

export default function Privacy() {
  return (
    <Page>
      <section className="pp-hero" aria-labelledby="pp-h">
        <nav className="crumbs" aria-label="Breadcrumb">
          <a href="/">Home</a>
          <span aria-hidden="true">/</span>
          <span aria-current="page">Privacy policy</span>
        </nav>
        <h1 id="pp-h">Privacy policy</h1>
        <p className="lede">
          {SITE.name} never sees your bank statement. This page explains exactly why, in plain words, and how you can check
          it.
        </p>
        <p className="pp-date">
          Last updated <time dateTime={SITE.updated}>{updated}</time>
        </p>
      </section>

      <div className="pp">
        <nav className="pp-toc" aria-label="On this page">
          <p>On this page</p>
          <ol>
            {TOC.map(([id, t]) => (
              <li key={id}>
                <a href={`#${id}`}>{t}</a>
              </li>
            ))}
          </ol>
        </nav>

        <article className="pp-body">
          <section id="short">
            <h2>The short version</h2>
            <ul className="ticks">
              <li>Your statement is converted inside your browser. It is never uploaded to us or anyone else.</li>
              <li>We have no server that could receive it, and the page blocks connections to other websites.</li>
              <li>No sign-up, no cookies, no analytics, no tracking.</li>
              <li>We do not collect, sell or share personal data, because we do not have any.</li>
            </ul>
          </section>

          <section id="ledger">
            <h2>What is collected</h2>
            <p>Everything the site touches, and where it ends up.</p>
            <div className="pp-ledger" role="table" aria-label="What is collected">
              <div className="pp-row pp-head" role="row">
                <span role="columnheader">Data</span>
                <span role="columnheader">Collected by {SITE.name}?</span>
                <span role="columnheader">What happens to it</span>
              </div>
              {LEDGER.map((r) => (
                <div className="pp-row" role="row" key={r.what}>
                  <span role="cell" className="pp-what">
                    {r.what}
                  </span>
                  <span role="cell">
                    <span className={`stamp ${r.verdict}`}>{LABEL[r.verdict]}</span>
                  </span>
                  <span role="cell" className="pp-detail">
                    {r.detail}
                  </span>
                </div>
              ))}
            </div>
          </section>

          <section id="how">
            <h2>How the converter works</h2>
            <p>
              {SITE.name} is a set of static files: HTML, JavaScript and WebAssembly. When you choose a PDF, your browser
              reads it from your disk into memory, finds the transaction table, checks every running balance and builds the
              Excel or CSV file, all on your device. Scanned PDFs are read with an OCR engine that also runs on your device.
            </p>
            <p>
              The site sends a Content Security Policy that tells your browser to refuse connections to any address other
              than {SITE.name}'s own files. Even if a bug tried to send your data somewhere, the browser would block it. There
              is no form, upload endpoint or database behind the site.
            </p>
          </section>

          <section id="check">
            <h2>Check it yourself</h2>
            <ol className="pp-steps">
              <li>Open {SITE.name} and wait for the page to load.</li>
              <li>Turn off Wi-Fi and mobile data, or put the device in airplane mode.</li>
              <li>Convert a statement. It still works, because nothing needs to be sent anywhere.</li>
            </ol>
            <p>
              On a computer you can also open your browser's developer tools, go to the Network tab and watch: converting a
              statement makes no network request that carries your file.
            </p>
          </section>

          <section id="storage">
            <h2>Cookies and storage</h2>
            <p>
              We do not set cookies. The only thing stored on your device is your browser's normal cache of the site files
              and, after your first scanned PDF, the OCR engine and its English language data. None of it contains personal
              data. You can remove it at any time by clearing this site's data in your browser settings.
            </p>
          </section>

          <section id="hosting">
            <h2>Hosting and logs</h2>
            <p>
              The site files are served by Vercel Inc. Like every web host, Vercel's servers record basic details of each
              request, such as IP address, browser type, time and the page address, to deliver the site and protect it from
              abuse. We do not use these logs to identify or profile you. They are handled under{' '}
              <a href="https://vercel.com/legal/privacy-policy" rel="noopener">
                Vercel's privacy policy
              </a>
              . Requests for site files never include your statement, its password or anything read from it.
            </p>
          </section>

          <section id="future">
            <h2>Ads and new features</h2>
            <p>
              {SITE.name} is free and may show advertising in future to cover its costs. Before any advertising, analytics or
              other new feature changes what this page describes, we will update this policy and the date at the top. If ads
              are added, they will not be able to read your statement, and we will name the ad partner and the cookies it
              uses here, with a choice to accept or decline where the law requires it.
            </p>
          </section>

          <section id="rights">
            <h2>Your rights</h2>
            <p>
              Under India's Digital Personal Data Protection Act, 2023 you have the right to know what personal data is
              processed about you, to have it corrected or erased, and to raise a grievance. Because {SITE.name} does not
              collect your statement or any account data, we hold nothing about you to access, correct or erase. For
              questions about request logs kept by our host, or anything else on this page, contact us using the details
              below.
            </p>
          </section>

          <section id="children">
            <h2>Children</h2>
            <p>
              {SITE.name} is meant for adults managing their own bank records. It does not knowingly process data about
              children, and it collects no personal data from anyone.
            </p>
          </section>

          <section id="disclaimer">
            <h2>Accuracy and banks</h2>
            <p>
              The converter checks every row against the running balance and highlights rows that do not match, but it
              cannot guarantee a perfect result for every PDF. Compare important figures with the original. Always keep the
              PDF issued by your bank as the official record. {SITE.name} is independent and is not affiliated with any bank;
              bank names are used only to describe which statements it reads.
            </p>
          </section>

          <section id="changes">
            <h2>Changes and contact</h2>
            <p>
              When this policy changes, the new version is published on this page with a new date at the top. Significant
              changes, such as adding advertising, will also be noted on the home page.
            </p>
            {SITE.contactEmail ? (
              <p>
                Questions or grievances: <a href={`mailto:${SITE.contactEmail}`}>{SITE.contactEmail}</a>. We reply within 7
                working days.
              </p>
            ) : null}
          </section>
        </article>
      </div>
    </Page>
  );
}

import { Hero } from '../components/Converter';
import { Faq, Page, Steps } from '../components/Shell';
import { BANK_PAGES } from '../content/banks';
import { HOME_FAQ, steps, BANK_COUNT } from '../content/faq';
import { SITE } from '../site';

const GROUPS = ['Public sector', 'Private sector', 'Small finance', 'Payments bank', 'Foreign', 'Co-operative & regional'] as const;

export function PrivacyFacts() {
  return (
    <section className="privacy" id="privacy" aria-labelledby="privacy-h">
      <div>
        <h2 id="privacy-h">A private converter: your statement is never uploaded</h2>
        <p className="lede small">
          Many converters upload your PDF to a server. This one does not: it is a secure, offline-capable bank statement
          converter made of static files, with no backend to receive anything.
        </p>
        <p className="more">
          <a href="/privacy">Read the privacy policy</a>
        </p>
      </div>
      <dl className="facts">
        <div>
          <dt>No upload</dt>
          <dd>The PDF is opened in your browser's memory and discarded when you close the tab.</dd>
        </div>
        <div>
          <dt>Locked by the browser</dt>
          <dd>The page tells your browser to block connections to any other site, so even a bug could not send data out.</dd>
        </div>
        <div>
          <dt>No account, no cookies</dt>
          <dd>No sign-up, no tracking scripts, no analytics.</dd>
        </div>
        <div>
          <dt>Works offline</dt>
          <dd>Once the page has loaded, turn off the internet and convert as many statements as you like.</dd>
        </div>
      </dl>
    </section>
  );
}

export function ExcelPreview() {
  return (
    <section className="xl" aria-labelledby="xl-h">
      <div className="xl-copy">
        <h2 id="xl-h">An Excel file you can use straight away</h2>
        <p className="lede small">Two sheets, formatted the way an accountant would set them up.</p>
        <ul className="ticks">
          <li>
            <strong>Summary:</strong> opening and closing balance, money in and out, a month-by-month table and your
            largest credits and debits.
          </li>
          <li>
            <strong>Transactions:</strong> real Excel dates, amounts in lakh and crore format, filters on every column and
            a frozen header.
          </li>
          <li>
            <strong>Check column:</strong> a tick on every row whose running balance matches the bank, and a red row where
            it does not.
          </li>
          <li>
            <strong>Live totals:</strong> totals are formulas, so they update when you filter or edit.
          </li>
        </ul>
      </div>
      <figure className="xl-sheet" aria-label="Preview of the Summary sheet">
        <div className="xl-band">
          <span className="xl-name">{SITE.name}</span>
          <span>Bank statement summary</span>
        </div>
        <div className="xl-cards">
          <div className="c-ink">
            <span>Opening balance</span>
            <b>₹78,857.56</b>
          </div>
          <div className="c-cr">
            <span>Money in</span>
            <b>₹4,48,989.02</b>
          </div>
          <div className="c-dr">
            <span>Money out</span>
            <b>₹2,15,365.24</b>
          </div>
          <div className="c-ink">
            <span>Closing balance</span>
            <b>₹3,12,481.34</b>
          </div>
        </div>
        <table className="xl-table">
          <thead>
            <tr>
              <th>Date</th>
              <th>Description</th>
              <th className="num">Debit</th>
              <th className="num">Credit</th>
              <th className="num">Balance</th>
              <th>Check</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td>02-Apr-2024</td>
              <td>Cash deposit by self</td>
              <td />
              <td className="num cr">47,242.56</td>
              <td className="num">1,26,100.12</td>
              <td className="ok">✓</td>
            </tr>
            <tr>
              <td>03-Apr-2024</td>
              <td>NEFT invoice payment</td>
              <td className="num dr">8,179.61</td>
              <td />
              <td className="num">1,17,920.51</td>
              <td className="ok">✓</td>
            </tr>
            <tr>
              <td>03-Apr-2024</td>
              <td>POS Uber India</td>
              <td className="num dr">11,972.60</td>
              <td />
              <td className="num">1,05,947.91</td>
              <td className="ok">✓</td>
            </tr>
          </tbody>
        </table>
        <figcaption>Sample data. Your file uses your own statement.</figcaption>
      </figure>
    </section>
  );
}

function Accuracy() {
  return (
    <section className="acc" aria-labelledby="acc-h">
      <h2 id="acc-h">How accurate is it?</h2>
      <p className="lede small">
        Every row is checked against the running balance printed by the bank, so you can see at a glance whether the
        conversion is exact. Results from our own tests on 12 bank layouts and a real SBI statement:
      </p>
      <table className="acc-table">
        <thead>
          <tr>
            <th scope="col">Statement type</th>
            <th scope="col" className="num">Amounts correct</th>
            <th scope="col" className="num">Dates correct</th>
            <th scope="col" className="num">Time</th>
          </tr>
        </thead>
        <tbody>
          <tr>
            <th scope="row">Digital PDF from net banking</th>
            <td className="num">100%</td>
            <td className="num">100%</td>
            <td className="num">under 1 second</td>
          </tr>
          <tr>
            <th scope="row">Clean scan (OCR)</th>
            <td className="num">100%</td>
            <td className="num">100%</td>
            <td className="num">3 to 6 s per page</td>
          </tr>
          <tr>
            <th scope="row">Poor-quality scan (OCR)</th>
            <td className="num">91 to 100%</td>
            <td className="num">98 to 100%</td>
            <td className="num">3 to 6 s per page</td>
          </tr>
        </tbody>
      </table>
    </section>
  );
}

export default function Home() {
  return (
    <Page>
      <Hero
        title="Bank statement PDF to Excel, without uploading it."
        lede={`Your statement is read inside this browser tab. Nothing is sent to a server, so nobody, including us, ever sees your transactions. Free for ${BANK_COUNT}+ Indian banks.`}
      />
      <Steps items={steps()} />
      <ExcelPreview />
      <PrivacyFacts />
      <Accuracy />
      <section className="banks" id="banks" aria-labelledby="banks-h">
        <h2 id="banks-h">Banks</h2>
        <p className="lede small">
          {SITE.name} recognises {BANK_COUNT} Indian banks by name and IFSC. It reads the table layout itself, so
          statements from banks not listed here usually work too.
        </p>
        <div className="bank-cols">
          {GROUPS.map((g) => (
            <div key={g}>
              <h3>{g}</h3>
              <ul>
                {BANK_PAGES.filter((p) => p.bank.group === g && !p.mergedInto).map((p) => (
                  <li key={p.path}>
                    <a href={p.path}>{p.fullName}</a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        <p className="merged">
          Older statements from merged banks convert too:{' '}
          {BANK_PAGES.filter((p) => p.mergedInto).map((p, i, all) => (
            <span key={p.path}>
              <a href={p.path}>{p.fullName}</a>
              {i < all.length - 1 ? ', ' : '.'}
            </span>
          ))}
        </p>
      </section>
      <Faq items={HOME_FAQ} />
    </Page>
  );
}

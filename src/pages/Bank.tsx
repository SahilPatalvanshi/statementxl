import { Hero } from '../components/Converter';
import { Faq, Page, Steps } from '../components/Shell';
import { an, related, type BankPage } from '../content/banks';
import { bankFaq, steps } from '../content/faq';
import { ExcelPreview, PrivacyFacts } from './Home';
import { SITE } from '../site';

const USES = [
  ['Income tax return', 'Total interest, salary credits and large deposits for your ITR in a few clicks.'],
  ['GST and bookkeeping', 'Match receipts and payments against invoices, or hand the file to your CA.'],
  ['Loan and visa paperwork', 'Monthly balances and average balance, worked out from the Summary sheet.'],
  ['Monthly budget', 'Filter UPI, card and ATM spends and see where the money went each month.'],
] as const;

export default function Bank({ page }: { page: BankPage }) {
  const { bank, fullName, label, phrase, mergedInto } = page;
  return (
    <Page>
      <Hero
        crumbs={
          <nav className="crumbs" aria-label="Breadcrumb">
            <a href="/">Home</a>
            <span aria-hidden="true">/</span>
            <a href="/#banks">Banks</a>
            <span aria-hidden="true">/</span>
            <span aria-current="page">{fullName}</span>
          </nav>
        }
        title={`${phrase.charAt(0).toUpperCase() + phrase.slice(1)} to Excel`}
        lede={`Convert ${an(fullName)} statement PDF to Excel or CSV for free. It is read inside this browser tab, so the statement is never uploaded. Password-protected and scanned ${label} statements work too.`}
      />

      <section className="about-bank" aria-labelledby="ab-h">
        <h2 id="ab-h">About {label} statements</h2>
        <dl className="kv">
          <div>
            <dt>Bank</dt>
            <dd>{fullName}</dd>
          </div>
          <div>
            <dt>Type</dt>
            <dd>{bank.group === 'Co-operative & regional' ? 'Co-operative or regional bank' : `${bank.group} bank`}</dd>
          </div>
          <div>
            <dt>IFSC prefix</dt>
            <dd>
              <code>{bank.code}</code>, as in <code>{bank.code}0XXXXXX</code>
            </dd>
          </div>
          <div>
            <dt>How it is recognised</dt>
            <dd>From the IFSC or the bank name printed on the statement, automatically.</dd>
          </div>
          {mergedInto && (
            <div>
              <dt>Merger</dt>
              <dd>
                Now part of {mergedInto}. Statements issued before the merger still convert.
              </dd>
            </div>
          )}
          <div>
            <dt>Output</dt>
            <dd>Excel (.xlsx) with Summary and Transactions sheets, or CSV.</dd>
          </div>
        </dl>
      </section>

      <Steps items={steps(phrase)} title={`How to convert ${an(phrase)} to Excel`} />
      <ExcelPreview />

      <section className="uses" aria-labelledby="uses-h">
        <h2 id="uses-h">What people use it for</h2>
        <dl>
          {USES.map(([t, d]) => (
            <div key={t}>
              <dt>{t}</dt>
              <dd>{d}</dd>
            </div>
          ))}
        </dl>
      </section>

      <PrivacyFacts />
      <Faq items={bankFaq(page)} title={`${label} statement questions`} />

      <section className="related" aria-labelledby="rel-h">
        <h2 id="rel-h">Other banks</h2>
        <ul>
          {related(page).map((p) => (
            <li key={p.path}>
              <a href={p.path}>{p.phrase.charAt(0).toUpperCase() + p.phrase.slice(1)} to Excel</a>
            </li>
          ))}
        </ul>
        <p className="small-print">
          {SITE.name} is an independent tool and is not affiliated with, endorsed by or connected to {fullName}. Bank names
          are used only to describe which statements the converter reads.
        </p>
      </section>
    </Page>
  );
}

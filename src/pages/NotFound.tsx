import { Page } from '../components/Shell';
import { POPULAR } from '../content/banks';

export default function NotFound() {
  return (
    <Page>
      <section className="pp-hero" aria-labelledby="nf-h">
        <h1 id="nf-h">This page is not in the ledger</h1>
        <p className="lede">The address may be mistyped or the page may have moved.</p>
        <p className="more">
          <a className="btn primary" href="/">Go to the converter</a>
        </p>
        <ul className="nf-links">
          {POPULAR.slice(0, 6).map((p) => (
            <li key={p.path}>
              <a href={p.path}>{p.label} statement to Excel</a>
            </li>
          ))}
        </ul>
      </section>
    </Page>
  );
}

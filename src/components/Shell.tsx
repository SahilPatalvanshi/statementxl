import type { ReactNode } from 'react';
import { SITE } from '../site';
import { POPULAR } from '../content/banks';

export function Logo({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 26 26" aria-hidden="true">
      <rect x="1" y="1" width="24" height="24" rx="3" fill="var(--ink)" />
      <path d="M7 1v24" stroke="var(--stamp)" strokeWidth="1.5" />
      <path d="M10 8h11M10 13h11M10 18h7" stroke="var(--sheet)" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

export function Header() {
  return (
    <header className="top">
      <a className="brand" href="/" aria-label={`${SITE.name} home`}>
        <Logo />
        {SITE.name}
      </a>
      <nav aria-label="Main">
        <a href="/#how">How it works</a>
        <a href="/#banks">Banks</a>
        <a href="/privacy">Privacy</a>
        <a href="/#faq">Questions</a>
      </nav>
    </header>
  );
}

export function Footer() {
  const updated = new Date(SITE.updated + 'T00:00:00Z').toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
  return (
    <footer className="foot">
      <div className="foot-grid">
        <div className="foot-brand">
          <a className="brand" href="/">
            <Logo size={22} />
            {SITE.name}
          </a>
          <p>
            Converts bank statement PDFs to Excel and CSV inside your browser. Your statement is never uploaded. Not
            affiliated with any bank.
          </p>
        </div>
        <nav aria-label="Popular banks">
          <h2>Popular banks</h2>
          <ul>
            {POPULAR.slice(0, 8).map((p) => (
              <li key={p.path}>
                <a href={p.path}>{p.label} to Excel</a>
              </li>
            ))}
          </ul>
        </nav>
        <nav aria-label="Site">
          <h2>{SITE.name}</h2>
          <ul>
            <li>
              <a href="/">Converter</a>
            </li>
            <li>
              <a href="/#banks">All banks</a>
            </li>
            <li>
              <a href="/#faq">Questions</a>
            </li>
            <li>
              <a href="/privacy">Privacy policy</a>
            </li>
          </ul>
        </nav>
      </div>
      <p className="foot-note">
        Updated {updated}. Always keep the original PDF from your bank as the official record.
      </p>
    </footer>
  );
}

export function Page({ children }: { children: ReactNode }) {
  return (
    <>
      <a className="skip" href="#main">
        Skip to content
      </a>
      <Header />
      <main id="main">{children}</main>
      <Footer />
    </>
  );
}

export function Faq({ items, id = 'faq', title = 'Questions' }: { items: { q: string; a: string }[]; id?: string; title?: string }) {
  return (
    <section className="faq" id={id} aria-labelledby={`${id}-h`}>
      <h2 id={`${id}-h`}>{title}</h2>
      {items.map((x, i) => (
        <details key={x.q} open={i === 0}>
          <summary>
            <h3>{x.q}</h3>
          </summary>
          <p>{x.a}</p>
        </details>
      ))}
    </section>
  );
}

export function Steps({ items, title = 'How it works' }: { items: { name: string; text: string }[]; title?: string }) {
  return (
    <section className="steps" aria-labelledby="how">
      <h2 id="how">{title}</h2>
      <ol>
        {items.map((s) => (
          <li key={s.name}>
            <h3>{s.name}</h3>
            <p>{s.text}</p>
          </li>
        ))}
      </ol>
    </section>
  );
}

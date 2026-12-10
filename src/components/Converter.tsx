import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { ParseResult } from '../engine/types';

type State =
  | { s: 'idle' }
  | { s: 'reading'; file: File }
  | { s: 'ocr'; file: File; done: number; total: number; loading: boolean }
  | { s: 'password'; file: File; wrong: boolean }
  | { s: 'done'; file: File; r: ParseResult }
  | { s: 'error'; file?: File; msg: string };

const inr = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (n: number | null | undefined) => (n == null ? '' : inr.format(n));
const fmtDate = (iso: string | null | undefined) => {
  if (!iso) return '—';
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, m - 1, d).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' });
};
const maskAcc = (a: string | null) => (a ? (a.length > 4 ? '•••• ' + a.slice(-4) : a) : '—');

/** The page's first screen: copy on the left, the converter sheet on the right. */
export function Hero({ title, lede, crumbs }: { title: ReactNode; lede: ReactNode; crumbs?: ReactNode }) {
  const [st, setSt] = useState<State>({ s: 'idle' });
  const [drag, setDrag] = useState(false);
  const [online, setOnline] = useState(true);
  const inputRef = useRef<HTMLInputElement>(null);
  const pwRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setOnline(navigator.onLine);
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => {
      window.removeEventListener('online', on);
      window.removeEventListener('offline', off);
    };
  }, []);

  const run = useCallback(async (file: File, password?: string) => {
    if (!/\.pdf$/i.test(file.name) && file.type !== 'application/pdf') {
      setSt({ s: 'error', file, msg: 'That file is not a PDF. Download the statement from your net banking as a PDF and try again.' });
      return;
    }
    setSt({ s: 'reading', file });
    try {
      const { convertPdf } = await import('../lib/pdf');
      const r = await convertPdf(file, {
        password,
        onOcrStart: (total) => setSt({ s: 'ocr', file, done: 0, total, loading: true }),
        onOcrProgress: (done, total, stage) => setSt({ s: 'ocr', file, done, total, loading: stage === 'loading' }),
      });
      if (r.warnings.includes('scanned')) {
        setSt({ s: 'error', file, msg: 'No text could be read from this PDF, even with OCR. Try a clearer scan, or download the e-statement from net banking.' });
      } else if (!r.transactions.length) {
        setSt({ s: 'error', file, msg: 'No transaction table was found in this PDF. If it is a bank statement, please tell us the bank so we can add its layout.' });
      } else {
        setSt({ s: 'done', file, r });
        void import('../lib/export');
      }
    } catch (e) {
      const pw = e as { message?: string; wrong?: boolean };
      if (pw?.message === 'need-password' || pw?.message === 'wrong-password') setSt({ s: 'password', file, wrong: !!pw.wrong });
      else setSt({ s: 'error', file, msg: 'This PDF could not be opened. It may be damaged; try downloading it again.' });
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      void import('../lib/pdf');
      void import('../lib/export'); // fetched up front so Excel download works offline
    }, 300);
    return () => clearTimeout(t);
  }, []);

  useEffect(() => {
    if (st.s === 'password') pwRef.current?.focus();
  }, [st]);

  const onFiles = (files: FileList | null) => {
    const f = files?.[0];
    if (f) void run(f);
  };

  const reset = () => {
    setSt({ s: 'idle' });
    if (inputRef.current) inputRef.current.value = '';
  };


  return (
    <section className={`hero ${st.s === 'done' ? 'has-result' : ''}`}>
      <div className="hero-copy">
        {crumbs}
        <h1>{title}</h1>
        <p className="lede">{lede}</p>
        <p className={`net ${online ? '' : 'off'}`} role="status">
          <span className="dot" aria-hidden="true" />
          {online
            ? 'Want proof? Switch off Wi-Fi now. Conversion still works.'
            : 'You are offline, and conversion still works. That is the proof.'}
        </p>
      </div>

      <div
        className={`ledger ${drag ? 'drag' : ''} ${st.s === 'done' ? 'filled' : ''}`}
        onDragOver={(e) => {
          e.preventDefault();
          setDrag(true);
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={(e) => {
          e.preventDefault();
          setDrag(false);
          onFiles(e.dataTransfer.files);
        }}
      >
        <input ref={inputRef} type="file" accept="application/pdf,.pdf" hidden onChange={(e) => onFiles(e.target.files)} />

        {st.s === 'idle' && (
          <button className="drop" onClick={() => inputRef.current?.click()}>
            <span className="drop-title">Drop your statement PDF here</span>
            <span className="drop-sub">or choose a file. Password-protected and scanned PDFs work too.</span>
            <span className="btn primary as-span">Choose PDF</span>
          </button>
        )}

        {st.s === 'reading' && (
          <div className="panel" aria-live="polite">
            <div className="spinner" aria-hidden="true" />
            <p className="panel-title">Reading {st.file.name}</p>
            <p className="muted">On your device. This usually takes under a second.</p>
          </div>
        )}

        {st.s === 'ocr' && (
          <div className="panel" aria-live="polite">
            <div className="spinner" aria-hidden="true" />
            <p className="panel-title">
              {st.loading ? 'This is a scanned PDF. Loading the text reader…' : `Reading scanned page ${Math.min(st.done + 1, st.total)} of ${st.total}`}
            </p>
            <p className="muted">
              Scans are read with OCR on your device, which takes a few seconds per page. The first scan also downloads the
              reader (about 7 MB) once.
            </p>
            <progress className="bar" max={st.total} value={st.loading ? undefined : st.done} />
          </div>
        )}

        {st.s === 'password' && (
          <form
            className="panel"
            onSubmit={(e) => {
              e.preventDefault();
              const pw = pwRef.current?.value ?? '';
              if (pw) void run(st.file, pw);
            }}
          >
            <p className="panel-title">{st.wrong ? 'That password did not open the file' : 'This statement is password-protected'}</p>
            <p className="muted">
              Banks usually use part of your name with your date of birth, or your customer ID. The password stays in this tab.
            </p>
            <div className="pw-row">
              <label className="sr" htmlFor="pw">PDF password</label>
              <input id="pw" ref={pwRef} type="password" autoComplete="off" placeholder="PDF password" aria-invalid={st.wrong} />
              <button className="btn primary" type="submit">Open PDF</button>
            </div>
            <button type="button" className="link" onClick={reset}>Choose a different file</button>
          </form>
        )}

        {st.s === 'error' && (
          <div className="panel">
            <p className="panel-title">We could not convert {st.file ? st.file.name : 'this file'}</p>
            <p className="muted">{st.msg}</p>
            <button className="btn primary" onClick={reset}>Try another PDF</button>
          </div>
        )}

        {st.s === 'done' && <Result r={st.r} file={st.file} onReset={reset} />}
      </div>
    </section>
  );
}

function Result({ r, file, onReset }: { r: ParseResult; file: File; onReset: () => void }) {
  const check = r.balanceCheck;
  const pct = check == null ? null : Math.round(check * 100);
  const ok = pct != null && pct >= 99;
  const shown = r.transactions.slice(0, 300);
  const bad = mismatches(r);
  return (
    <div className="result">
      <div className="result-head">
        <div>
          <p className="bank">{r.meta.bank ?? 'Bank not recognised'}</p>
          <p className="muted">
            Account {maskAcc(r.meta.accountNumber)}, {fmtDate(r.meta.periodFrom)} to {fmtDate(r.meta.periodTo)}
          </p>
        </div>
        <div className="actions">
          <button className="btn primary" onClick={() => void import('../lib/export').then((m) => m.downloadXlsx(r, file.name))}>Download Excel</button>
          <button className="btn" onClick={() => void import('../lib/export').then((m) => m.downloadCsv(r, file.name))}>Download CSV</button>
        </div>
      </div>

      <dl className="totals">
        <div>
          <dt>Transactions</dt>
          <dd>{r.transactions.length}</dd>
        </div>
        <div>
          <dt>Money in</dt>
          <dd className="cr">₹{money(r.totals.credit)}</dd>
        </div>
        <div>
          <dt>Money out</dt>
          <dd className="dr">₹{money(r.totals.debit)}</dd>
        </div>
        <div>
          <dt>Closing balance</dt>
          <dd>{r.totals.closing == null ? '—' : '₹' + money(r.totals.closing)}</dd>
        </div>
      </dl>

      <p className={`check ${ok ? 'ok' : 'warn'}`}>
        {pct == null
          ? 'This statement has no running balance, so rows could not be cross-checked. Compare totals with the PDF.'
          : ok
            ? `Every running balance matches the bank's figures. ${r.warnings.includes('ocr') ? 'Read with OCR' : 'Converted'} in ${r.ms < 1000 ? `${Math.max(1, Math.round(r.ms))} ms` : `${(r.ms / 1000).toFixed(1)} s`}.`
            : `${pct}% of rows match the running balance. Check the highlighted rows against your PDF.`}
      </p>

      <div className="table-wrap" tabIndex={0} aria-label="Transactions preview">
        <table>
          <thead>
            <tr>
              <th>Date</th>
              <th>Description</th>
              <th className="num">Debit</th>
              <th className="num">Credit</th>
              <th className="num">Balance</th>
            </tr>
          </thead>
          <tbody>
            {shown.map((t, i) => (
              <tr key={i} className={bad.has(i) ? 'bad' : undefined}>
                <td className="date">{fmtDate(t.date)}</td>
                <td className="desc">{t.description}</td>
                <td className="num dr">{money(t.debit)}</td>
                <td className="num cr">{money(t.credit)}</td>
                <td className="num">{money(t.balance)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {r.transactions.length > shown.length && (
        <p className="muted small-print">Showing the first {shown.length} rows. The download has all {r.transactions.length}.</p>
      )}
      <button className="link" onClick={onReset}>Convert another statement</button>
    </div>
  );
}

/** Rows whose running balance does not follow from the previous row. */
function mismatches(r: ParseResult): Set<number> {
  const out = new Set<number>();
  const n = r.transactions.length;
  const rev = r.warnings.includes('newest-first');
  let prev: number | null = rev ? null : r.totals.opening;
  for (let k = 0; k < n; k++) {
    const i = rev ? n - 1 - k : k;
    const t = r.transactions[i];
    if (t.balance == null) continue;
    if (prev != null && Math.abs(prev - (t.debit ?? 0) + (t.credit ?? 0) - t.balance) > 0.011) out.add(i);
    prev = t.balance;
  }
  return out;
}

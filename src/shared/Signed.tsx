import { Fragment, useEffect, useState, type ReactNode } from 'react';
import './signed.css';

/**
 * The signed copy of an accepted proposal (server/signed.ts), the same page in the admin and in the client's portal.
 * Everything on it comes from `record`, the exact text the fingerprint was made from, so what is shown is what can be checked.
 * Printing shows only this page (signed.css), so "Save as PDF" in any browser gives the document.
 */
export interface SignedCopy { record: string; fingerprint: string; made_later: boolean; kept_at: string | null }
interface Pay { label: string; amount: number; sales_tax: number; total: number; by_card: number | null; due: string }
interface Rec {
  seller: { name: string; state: string; signer: string; email: string; web: string }; made: string; made_later: boolean; made_note?: string;
  proposal: { id: number; number: string; title: string; intro: string; parts: { text: string; detail: string; price: number; group?: string }[]; needs: string[]; steps: string[]; without: string[]; after: string; weeks: number | null; valid_until: string | null; sent_at: string | null; credit_line: boolean; monthly: number };
  price: { one_time: number; sales_tax: { rate: number; on: string[] | null; amount: number } | null; total: number; by_card: { total: number; sales_tax: number } | null };
  payments: Pay[]; terms: Record<string, string>; projects: { id: number; name: string }[];
  agreement: { version: number; published: string | null; text: string } | null;
  client: { signed_as: string; email: string; account_name: string | null; company: string | null };
  accepted_at: { utc: string | null; eastern: string };
}

const usd = (n: number) => `${n < 0 ? '-' : ''}$${Math.abs(n).toLocaleString('en-US', { minimumFractionDigits: n % 1 ? 2 : 0, maximumFractionDigits: 2 })}`;
const date = (s: string | null) => (s ? new Date(s.length === 10 ? `${s}T12:00:00Z` : s).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric', timeZone: s.length === 10 ? 'UTC' : 'America/New_York' }) : '');
/** What the notes kept with the yes are about (server/portal.ts writes them into acceptances). */
const TERMS: Record<string, string> = { card_means: 'Paying by card', line_means: 'The small gerz.dev line at the bottom of the site', monthly_means: 'Care after launch', others: 'Running costs at other companies', projects_mean: 'Several projects' };
const hex = (b: ArrayBuffer) => [...new Uint8Array(b)].map((x) => x.toString(16).padStart(2, '0')).join('');
const bold = (s: string): ReactNode[] => s.split(/\*\*(.+?)\*\*/g).map((x, i) => (i % 2 ? <b key={i}>{x}</b> : x));
/** The few marks the agreement is written with: headings, lists, bold words and paragraphs (as on the portal's agreement page). */
const Paper = ({ text }: { text: string }) => <div className="sc-paper">{text.split(/\n{2,}/).map((s, i) => {
  const l = s.trim().split('\n');
  if (/^#{1,3} /.test(l[0])) return <Fragment key={i}><h4>{l[0].replace(/^#+ /, '')}</h4>{l.length > 1 && <p>{bold(l.slice(1).join(' '))}</p>}</Fragment>;
  return l.every((x) => /^[-*] /.test(x)) ? <ul key={i}>{l.map((x, j) => <li key={j}>{bold(x.slice(2))}</li>)}</ul> : <p key={i}>{bold(l.join(' '))}</p>;
})}</div>;
const Points = ({ title, list }: { title: string; list: string[] }) => (list.length ? <><h3>{title}</h3><ul className="sc-points">{list.map((x, i) => <li key={i}>{x}</li>)}</ul></> : null);

export default function Signed({ copy, mine }: { copy: SignedCopy; /** The client's own view: "you". */ mine?: boolean }) {
  const r = JSON.parse(copy.record) as Rec, o = r.proposal, [check, setCheck] = useState<'' | 'yes' | 'no'>('');
  // The browser makes the fingerprint again from the same text. A copy that was changed on its way would not fit.
  useEffect(() => { let on = true; crypto.subtle?.digest('SHA-256', new TextEncoder().encode(copy.record)).then((b) => on && setCheck(hex(b) === copy.fingerprint ? 'yes' : 'no'), () => {}); return () => { on = false; }; }, [copy]);
  const file = `gerz-dev-signed-copy-${o.number}.json`;
  const download = () => { const u = URL.createObjectURL(new Blob([copy.record], { type: 'application/json' })), a = document.createElement('a'); a.href = u; a.download = file; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(u), 2000); };
  const groups = o.parts.reduce<{ name: string; parts: Rec['proposal']['parts'] }[]>((l, x) => { const g = x.group ?? ''; const at = l.find((y) => y.name === g) ?? (l.push({ name: g, parts: [] }), l[l.length - 1]); at.parts.push(x); return l; }, []);
  const named = groups.length > 1 || (groups[0]?.name ?? '') !== '';
  const t = r.price.sales_tax, card = r.price.by_card, terms = Object.entries(TERMS).filter(([k]) => r.terms[k]).map(([k, name]) => [name, r.terms[k]]);
  const words = o.intro.trim() || o.needs.length || o.steps.length || o.without.length || o.after.trim();
  return (
    <article className="sc" aria-labelledby="sc-title">
      <header className="sc-head">
        <div className="sc-firm"><b>{r.seller.name}</b><span>A {r.seller.state} limited liability company · {r.seller.web.replace(/^https:\/\//, '')} · {r.seller.email}</span></div>
        <p className="sc-kicker">Signed copy</p>
        <h1 id="sc-title">{o.title}</h1>
        <p className="sc-lead">Proposal {o.number}, accepted by {r.client.signed_as || 'the client'}{r.accepted_at.utc ? ` on ${date(r.accepted_at.utc)}` : ''}.</p>
        {r.made_later && <p className="sc-later"><b>{r.made}.</b> This proposal was accepted before signed copies were kept, or the copy could not be written at that moment. It was put together afterwards from what was stored with the acceptance.{r.made_note ? ` ${r.made_note}` : ''}</p>}
        <div className="sc-acts"><button type="button" className="sc-btn" onClick={() => print()}>Print or save as PDF</button><button type="button" className="sc-btn" onClick={download}>Download the record</button></div>
      </header>

      <section aria-labelledby="sc-who"><h2 id="sc-who">Who agreed, and when</h2>
        <dl className="sc-facts">
          <div><dt>Seller</dt><dd>{r.seller.name}, signed for by {r.seller.signer}</dd></div>
          <div><dt>Client</dt><dd>{r.client.signed_as}{r.client.company && <span>{r.client.company}</span>}{r.client.account_name && r.client.account_name !== r.client.signed_as && <span>Account: {r.client.account_name}</span>}</dd></div>
          <div><dt>Client's email</dt><dd>{r.client.email}</dd></div>
          <div><dt>Accepted, Eastern time</dt><dd>{r.accepted_at.eastern}</dd></div>
          <div><dt>Accepted, UTC</dt><dd className="sc-mono">{r.accepted_at.utc ?? 'Not stored'}</dd></div>
          <div><dt>How</dt><dd>On {mine ? 'your' : 'their'} own page at gerz.dev, which opens only with a code sent to {mine ? 'your' : 'their'} email, by typing {mine ? 'your' : 'their'} full name and pressing Accept the proposal.</dd></div>
          {o.sent_at && <div><dt>Proposal sent</dt><dd>{date(o.sent_at)}{o.valid_until && `, good until ${date(o.valid_until)}`}</dd></div>}
          <div><dt>Agreement</dt><dd>{r.agreement ? `Version ${r.agreement.version}${r.agreement.published ? `, published ${date(r.agreement.published)}` : ''}, in full below` : 'No agreement version was stored with this acceptance.'}</dd></div>
        </dl>
      </section>

      <section aria-labelledby="sc-what"><h2 id="sc-what">What was agreed</h2>
        {groups.map((g, i) => <div key={i} className="sc-group">{named && <h3>{g.name || o.title}</h3>}<ul className="sc-parts">{g.parts.map((x, j) => <li key={j}><div><b>{x.text}</b>{x.detail && <span>{x.detail}</span>}</div>{x.price !== 0 && <em>{usd(x.price)}</em>}</li>)}</ul></div>)}
        {o.weeks ? <p className="sc-soft">Ready in about {o.weeks === 1 ? 'a week' : `${o.weeks} weeks`}.</p> : null}
      </section>

      <section aria-labelledby="sc-price"><h2 id="sc-price">Price and payments</h2>
        <dl className="sc-sum">
          <div><dt>The whole project</dt><dd>{usd(r.price.one_time)}</dd></div>
          {t && <div><dt>Sales tax, {t.rate}%{t.on?.length ? ` on ${t.on.join(', ')}` : ''}</dt><dd>{usd(t.amount)}</dd></div>}
          <div className="sc-total"><dt>Together</dt><dd>{usd(r.price.total)}</dd></div>
          {card && <div><dt>Together, by card{card.sales_tax > 0 ? `, with ${usd(card.sales_tax)} sales tax` : ''}</dt><dd>{usd(card.total)}</dd></div>}
        </dl>
        {r.payments.length > 0 && <><h3>Payment schedule</h3><ol className="sc-pays">{r.payments.map((y, i) => <li key={i}><div><b>{y.label}</b><span>{y.due}</span>{y.sales_tax > 0 && <span>{usd(y.amount)} plus {usd(y.sales_tax)} sales tax</span>}{y.by_card != null && <span>By card: {usd(y.by_card)}</span>}</div><em>{usd(y.total)}</em></li>)}</ol></>}
        {(o.monthly > 0 || terms.length > 0) && <><h3>Kept with the yes</h3><dl className="sc-terms">
          {o.monthly > 0 && !r.terms.monthly_means && <div><dt>Monthly care</dt><dd>Nothing monthly is part of this acceptance. Care, {usd(o.monthly)} a month, is chosen after launch.</dd></div>}
          {terms.map(([name, x]) => <div key={name}><dt>{name}{name === 'Monthly care' && o.monthly > 0 ? `, ${usd(o.monthly)} a month` : ''}</dt><dd>{x}</dd></div>)}
        </dl></>}
      </section>

      {r.projects.length > 0 && <section aria-labelledby="sc-proj"><h2 id="sc-proj">{r.projects.length === 1 ? 'The project it started' : 'The projects it started'}</h2><ul className="sc-points">{r.projects.map((p) => <li key={p.id}>{p.name}</li>)}</ul></section>}

      {words && <section aria-labelledby="sc-words"><h2 id="sc-words">The proposal's words</h2>
        {o.intro.trim() && <div className="sc-pre">{o.intro.trim()}</div>}
        <Points title="What was needed from the client" list={o.needs} /><Points title="How it goes" list={o.steps} /><Points title="Not included" list={o.without} />
        {o.after.trim() && <><h3>After launch</h3><div className="sc-pre">{o.after.trim()}</div></>}
      </section>}

      {r.agreement && <section aria-labelledby="sc-deal" className="sc-deal"><h2 id="sc-deal">The agreement, version {r.agreement.version}</h2><p className="sc-soft">The whole text as it was published{r.agreement.published ? ` on ${date(r.agreement.published)}` : ''} and accepted with this proposal.</p><Paper text={r.agreement.text.replace(/^# .+\n+/, '')} /></section>}

      <section aria-labelledby="sc-signs" className="sc-signs"><h2 id="sc-signs" className="sc-hush">Signatures</h2>
        <div><p className="sc-soft">For {r.seller.name}</p><b>{r.seller.signer}</b><span>Sent the proposal{o.sent_at ? ` on ${date(o.sent_at)}` : ''}</span></div>
        <div><p className="sc-soft">Client</p><b>{r.client.signed_as}</b><span>Signed by typing the full name, {r.accepted_at.eastern}</span></div>
      </section>

      <section aria-labelledby="sc-print" className="sc-check"><h2 id="sc-print">Fingerprint</h2>
        <p className="sc-hash sc-mono">{copy.fingerprint.match(/.{1,8}/g)!.join(' ')}</p>
        <p className="sc-soft">The SHA-256 fingerprint of the record this page shows. {r.seller.name} keeps the record so that it can't be changed. Change one letter in it and the fingerprint is completely different.{copy.kept_at ? ` Kept since ${date(copy.kept_at)}.` : ''}</p>
        {check && <p className={`sc-ok${check === 'no' ? ' bad' : ''}`} role="status">{check === 'yes' ? 'Checked in this browser just now: the record fits the fingerprint.' : 'Checked in this browser just now: the record does not fit the fingerprint.'}</p>}
        <h3>How to check it</h3>
        <ol className="sc-how">
          <li>Download the record on this page at gerz.dev, with Download the record. It is the file {file}.</li>
          <li>Make its SHA-256 fingerprint. On a Mac, in Terminal: <code>shasum -a 256 {file}</code>. On Windows: <code>certutil -hashfile {file} SHA256</code>. On Linux: <code>sha256sum {file}</code>.</li>
          <li>The result has to be the 64 characters above, without the spaces. If it is, the file is exactly the record {r.seller.name} keeps.</li>
        </ol>
        <p className="sc-soft">{r.made}. Proposal {o.number}.</p>
      </section>
    </article>
  );
}

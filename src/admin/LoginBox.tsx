import { useState, type FormEvent } from 'react';
import { KEPT_DAYS, makeBox, openBox, relock, unseal, weak, type Locked, type Login, type Sealed, type SentState } from '../shared/secretbox';
import { api } from './api';
import { note, oops, refresh, useData } from './store';
import { since, until } from './time';
import { Block, Field, Icon, Sheet } from './ui';
import './loginbox.css';

/**
 * The login box (server/secretbox.ts): logins clients send from their page, sealed in their browser for Alex's key. Here Alex makes that key, and opens a login once.
 * The passphrase is typed here and goes nowhere: the private key is opened in this browser, the login is opened in this browser, and nothing of either is kept in storage.
 * The list (admin/secretbox) holds names and labels only. The sealed key and a sealed login come from their own calls, never through the page store.
 */
interface Item { id: number; project_id: number; key_id: number; label: string; state: SentState; created_at: string; opened_at: string | null; saved_at: string | null; project: string; person: number; who: string }
interface Page { box: { id: number; created_at: string; changed_at: string | null; waiting: number } | null; list: Item[] }
interface Opened { id: number; project_id: number; key_id: number; label: string; sealed: Sealed }
const ITEM: Record<SentState, (i: Item) => string> = {
  waiting: (i) => `Sent ${since(i.created_at)}. Deletes itself ${until(new Date(+new Date(i.created_at) + KEPT_DAYS * 864e5).toISOString()).text} if you don't open it.`,
  opened: (i) => `Opened ${since(i.opened_at!)}${i.saved_at ? ', saved in Bitwarden' : ''}. Gone from gerz.dev.`,
  expired: () => `Nobody opened it within ${KEPT_DAYS} days, so it deleted itself.`,
  renewed: () => 'Deleted when you started over with a new passphrase.',
};

/** On Today: each login that waits. Nothing when none does. */
export function LoginsWaiting() {
  const d = useData<Page>('admin/secretbox', 60_000).data, [open, setOpen] = useState<Item | null>(null), waiting = d?.list.filter((i) => i.state === 'waiting') ?? [];
  // The open login stands beside the block, not in it: opening the last one that waits empties the list, and the block goes, while the login must stay on the screen
  // until Alex has saved it (the server deleted it in that moment).
  return <>
    {waiting.length > 0 && <Block title="Logins that arrived" count={waiting.length} className="sb">
      <ul className="todos">{waiting.map((i) => <li key={i.id} className="todo"><div><b>A login arrived: {i.label}</b><p><span>from <a href={`#client/${i.person}`}>{i.who}</a></span><span>{ITEM.waiting(i)}</span></p></div><button className="btn" onClick={() => setOpen(i)}><Icon n="lock" s={18} />Open</button></li>)}</ul>
    </Block>}
    {open && <OpenLogin item={open} close={() => setOpen(null)} />}
  </>;
}
/** On a client's page: what they sent lately, and Open for what waits. Nothing when they never sent one. */
export function ClientLogins({ person }: { person: number }) {
  const d = useData<Page>(`admin/secretbox?person=${person}`, 60_000).data, [open, setOpen] = useState<Item | null>(null);
  if (!d?.list.length) return null;
  return <Block title="Logins they sent" count={d.list.filter((i) => i.state === 'waiting').length} className="sb">
    <ul className="todos">{d.list.map((i) => <li key={i.id} className={`todo sb-${i.state}`}><div><b>{i.state === 'waiting' ? `A login arrived: ${i.label}` : i.label}</b><p><span>{i.project}</span><span>{ITEM[i.state](i)}</span></p></div>{i.state === 'waiting' && <button className="btn" onClick={() => setOpen(i)}><Icon n="lock" s={18} />Open</button>}</li>)}</ul>
    {open && <OpenLogin item={open} close={() => setOpen(null)} />}
  </Block>;
}

const copy = (s: string, what: string) => navigator.clipboard.writeText(s).then(() => note(`${what} copied`), () => note('Copying is blocked in this browser. Mark it and copy it yourself', { bad: true }));
/** Asks the passphrase, opens the key here, then fetches the sealed login, which the server deletes in that moment, and opens it here. It shows once. */
function OpenLogin({ item, close }: { item: Item; close: () => void }) {
  const [pass, setPass] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [login, setLogin] = useState<Login | null>(null), [show, setShow] = useState(false);
  const go = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return;
    setBusy(true); setErr('');
    try {
      const l = await api<Locked & { id: number }>('admin/secretbox/key'), key = await openBox(l, pass);
      if (!key) return setErr("That passphrase doesn't open the box. Try again.");
      setPass('');
      const r = await api<Opened>(`admin/secretbox/${item.id}/open`, {}), got = await unseal(key, r.key_id, r.project_id, r.label, r.sealed);
      refresh();
      if (!got) return setErr(`It doesn't open: it was changed after it was sent, or sealed for another key. It's deleted now. Ask ${item.who} to send it again.`);
      setLogin(got);
    } catch (x) { setErr((x as Error).message); refresh(); } finally { setBusy(false); }
  };
  const saved = async () => {
    setBusy(true);
    try { await api(`admin/secretbox/${item.id}/saved`, {}); } catch (x) { oops(x); }
    navigator.clipboard?.writeText('').catch(() => {}); // What was copied leaves the clipboard too.
    setLogin(null); refresh(); note("Done. It's gone from gerz.dev."); close();
  };
  const shut = () => { navigator.clipboard?.writeText('').catch(() => {}); setLogin(null); close(); }; // Closed without Saved: what was copied leaves the clipboard all the same.
  if (login) return <Sheet title={item.label} close={shut}><div className="form sb-open">
    <p className="sb-warn wide"><Icon n="alert" s={18} />This shows only now. Copy it into Bitwarden, then press Saved it in Bitwarden. Closing this window loses it.</p>
    <dl className="sb-login wide">
      {login.user && <div><dt>Username</dt><dd><code>{login.user}</code><button type="button" className="btn small" onClick={() => copy(login.user, 'Username')}><Icon n="copy" s={16} />Copy</button></dd></div>}
      <div><dt>Password or secret</dt><dd><code aria-label={show ? undefined : 'Hidden. Press Show to see it'}>{show ? login.secret : '•'.repeat(Math.min(24, Math.max(8, login.secret.length)))}</code><button type="button" className="btn small" aria-pressed={show} onClick={() => setShow(!show)}><Icon n={show ? 'hidden' : 'shown'} s={16} />{show ? 'Hide' : 'Show'}</button><button type="button" className="btn small" onClick={() => copy(login.secret, 'Password')}><Icon n="copy" s={16} />Copy</button></dd></div>
      {login.note && <div><dt>Their note</dt><dd><p>{login.note}</p></dd></div>}
    </dl>
    <p className="soft wide">From {item.who}, for {item.project}.</p>
    <footer><i /><button type="button" className="go" disabled={busy} onClick={saved}><Icon n="check" s={18} />Saved it in Bitwarden</button></footer>
  </div></Sheet>;
  return <Sheet title={`Open: ${item.label}`} close={close}><form className="form sb-open" onSubmit={go}>
    <p className="wide">From {item.who}, for {item.project}. It shows once, here in this browser, and is deleted from our server in the same moment.</p>
    <input type="text" name="username" value="gerz.dev login box" autoComplete="username" readOnly hidden />
    <Field label="Your passphrase for the login box" wide><input type="password" data-first value={pass} autoComplete="current-password" onChange={(e) => { setPass(e.target.value); setErr(''); }} aria-invalid={!!err || undefined} /></Field>
    {err && <p className="sb-err wide" role="alert">{err}</p>}
    <footer><i /><button type="button" className="btn" onClick={close}>Cancel</button><button className="go" disabled={busy || !pass}>{busy ? 'Opening…' : 'Open it'}</button></footer>
  </form></Sheet>;
}

/** On the Assistant page: set up the login box, change its passphrase, or start over when it is lost. */
export function LoginBoxSetup() {
  const d = useData<Page>('admin/secretbox').data, [mode, setMode] = useState<'new' | 'change' | 'fresh' | null>(null);
  if (!d) return null;
  const b = d.box;
  return <Block title="Login box" className="sb">
    {b ? <p className="quiet-line">Set up {since(b.created_at)}{b.changed_at ? `, passphrase changed ${since(b.changed_at)}` : ''}. Clients send a login that can't come as an invite from their page, locked for you. {b.waiting ? `${b.waiting === 1 ? 'One waits' : `${b.waiting} wait`} on Today.` : ''}</p>
      : <p className="quiet-line">Clients can send us a login that can't come as an invite, like a test account for the App Store reviewers or an old host. It's locked in their browser, and only you can open it, once, with a passphrase only you know. Until it's set up, clients are asked for another way.</p>}
    <div className="sb-acts">{b ? <><button className="btn" onClick={() => setMode('change')}>Change passphrase</button><button className="txt" onClick={() => setMode('fresh')}>Lost it? Start over</button></> : <button className="go" onClick={() => setMode('new')}><Icon n="lock" s={18} />Set up login box</button>}</div>
    {mode && <SetUp mode={mode} box={b} close={() => setMode(null)} />}
  </Block>;
}
function SetUp({ mode, box, close }: { mode: 'new' | 'change' | 'fresh'; box: Page['box']; close: () => void }) {
  const [old, setOld] = useState(''), [p1, setP1] = useState(''), [p2, setP2] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const go = async (e: FormEvent) => {
    e.preventDefault(); if (busy) return;
    const why = weak(p1) ?? (p1 !== p2 ? "The two don't match." : mode === 'change' && p1 === old ? 'Choose a new one.' : null);
    if (why) return setErr(why);
    setBusy(true); setErr('');
    try {
      let locked: Locked | null;
      if (mode === 'change') { const l = await api<Locked & { id: number }>('admin/secretbox/key'); locked = await relock(l, old, p1); if (!locked) return setErr("Your current passphrase doesn't open the box."); }
      else locked = await makeBox(p1);
      await api('admin/secretbox/setup', { mode, id: box?.id, ...locked });
      setOld(''); setP1(''); setP2(''); refresh();
      note(mode === 'change' ? 'The new passphrase opens the login box now' : 'The login box is ready. Clients can send logins now'); close();
    } catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
  };
  const title = mode === 'new' ? 'Set up login box' : mode === 'change' ? 'Change passphrase' : 'Start over';
  return <Sheet title={title} close={close}><form className="form sb-open" onSubmit={go}>
    {mode === 'fresh' && <p className="sb-warn wide"><Icon n="alert" s={18} />A new passphrase makes a new key. {box?.waiting ? `The ${box.waiting === 1 ? 'login that waits' : `${box.waiting} logins that wait`} can't be opened with it, so ${box.waiting === 1 ? "it's" : "they're"} deleted, and the client sees "Please send it again".` : 'Nothing waits right now, so nothing is lost.'}</p>}
    {mode === 'change' && <p className="sb-warn wide"><Icon n="alert" s={18} />The key stays the same, so a copy of it from before still opens with the old passphrase. If somebody may know the old one, close this and use Start over instead.</p>}
    <p className="wide">Choose a passphrase only you know: four or five words work well. We never store it, and nobody can recover it. If you lose it, logins that wait can't be opened, and clients simply send them again. Keep it in Bitwarden.</p>
    <input type="text" name="username" value="gerz.dev login box" autoComplete="username" readOnly hidden />
    {mode === 'change' && <Field label="Current passphrase" wide><input type="password" data-first value={old} autoComplete="current-password" onChange={(e) => { setOld(e.target.value); setErr(''); }} /></Field>}
    <Field label={mode === 'change' ? 'New passphrase' : 'Passphrase'} hint="At least 12 characters"><input type="password" data-first={mode !== 'change' || undefined} value={p1} autoComplete="new-password" onChange={(e) => { setP1(e.target.value); setErr(''); }} /></Field>
    <Field label="The same again"><input type="password" value={p2} autoComplete="new-password" onChange={(e) => { setP2(e.target.value); setErr(''); }} /></Field>
    {err && <p className="sb-err wide" role="alert">{err}</p>}
    <footer><i /><button type="button" className="btn" onClick={close}>Cancel</button><button className="go" disabled={busy || !p1 || !p2 || (mode === 'change' && !old)}>{busy ? 'Making the key…' : mode === 'change' ? 'Change it' : mode === 'fresh' ? 'Start over' : 'Set it up'}</button></footer>
  </form></Sheet>;
}

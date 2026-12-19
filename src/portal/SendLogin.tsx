import { useEffect, useRef, useState } from 'react';
import { secretIn, type ClientAccess } from '../shared/access';
import { READ_ONLY } from '../shared/platform';
import { KEPT_DAYS, labelOf, LIMITS, packed, seal, type ClientBox, type Sent } from '../shared/secretbox';
import { ApiError, AS, call, near, newKey } from './api';
import { Go, Icon, Top, usePortal } from './ui';
import './access.css';

/**
 * "Send us a login" (#send-login, or #send-login/<access line>): for an account that can't invite us. The login is sealed here, on their device, for Alex's key (src/shared/secretbox.ts),
 * and only the sealed text goes to the server (server/secretbox.ts). Nothing typed here is kept on the device or in a draft, and nothing of it is shown again after sending.
 */
const WHEN: Record<Sent['state'], (s: Sent) => string> = {
  waiting: (s) => `Sent ${near(s.created_at)}. Waiting for Alex. Unopened, it deletes itself after ${KEPT_DAYS} days.`,
  opened: (s) => `Alex has it, since ${near(s.opened_at!)}. It's deleted from our server.`,
  expired: () => `Deleted unread after ${KEPT_DAYS} days. Send it again if we still need it.`,
  renewed: () => "We couldn't open it, because we renewed our login box. Please send it again.",
};
/** Their own browser and password managers shouldn't keep or check what is typed here. */
/** Hidden by drawing dots where the browser can, so no password manager takes it for a password of this site; elsewhere as a password field. */
const DOTS = typeof CSS !== 'undefined' && CSS.supports?.('-webkit-text-security', 'disc');
const QUIET = { autoComplete: 'off', autoCorrect: 'off', autoCapitalize: 'off', spellCheck: false, 'data-1p-ignore': true, 'data-lpignore': 'true', 'data-bwignore': true, 'data-form-type': 'other' } as const;

/** Inside a check-in (CheckIn.tsx): the project and what it's for come from the question, and the check-in keeps only the number of what was sent. */
export interface Embed { project: number; label: string; sent: (id: number, label: string) => void; close: () => void }

export default function SendLogin({ line = 0, embed }: { line?: number; embed?: Embed }) {
  const { home, project, say } = usePortal(), [d, setD] = useState<ClientBox | null>(null), [fail, setFail] = useState('');
  const [pid, setPid] = useState(embed?.project ?? project?.id ?? 0), [label, setLabel] = useState(embed ? labelOf(embed.label).slice(0, LIMITS.label) : ''), [user, setUser] = useState(''), [secret, setSecret] = useState(''), [note, setNote] = useState('');
  const [show, setShow] = useState(false), [err, setErr] = useState(''), [busy, setBusy] = useState(false), [done, setDone] = useState(''), sendKey = useRef('');
  useEffect(() => {
    let on = true;
    call<ClientBox>('secretbox').then((x) => on && setD(x), (e) => on && (e as ApiError).status !== 401 && setFail((e as ApiError).message));
    // From a line of the access list: what it is for, and its project, are filled in.
    if (line) call<ClientAccess>('access').then((a) => { const p = a.projects.find((x) => x.lines.some((l) => l.id === line)), l = p?.lines.find((x) => x.id === line); if (on && p && l) { setPid(p.id); setLabel((was) => was || l.name); } }, () => {});
    return () => { on = false; };
  }, [line]);
  const projects = home.projects, chosen = projects.find((p) => p.id === pid) ?? project ?? projects[0];

  const send = async () => {
    if (AS) return say(READ_ONLY, true);
    const l = labelOf(label), login = { user: user.trim(), secret, note: note.trim() }, inLabel = secretIn(l);
    const why = !l ? "Say what it's for, for example: App Store test account." : inLabel ? `That looks like ${inLabel}. Put it in "Password or secret", never in "What it's for".` : !secret.trim() ? 'Add the password or the secret.' : !packed(login) ? "That's too long to send in one go. Send it in two parts." : '';
    if (why) return setErr(why);
    if (!d?.box || !chosen) return;
    setBusy(true); setErr('');
    const key = (sendKey.current ||= newKey());
    try {
      let box = d.box;
      for (let tries = 0; ; tries++) {
        try {
          const sealed = await seal(box, chosen.id, l, login);
          const now = await call<ClientBox>('secretbox', { project_id: chosen.id, label: l, key_id: box.id, key, ...sealed });
          setD(now);
          if (embed) { const s = now.sent.filter((x) => x.project_id === chosen.id && x.label === l).sort((a, b) => b.id - a.id)[0]; if (s) embed.sent(s.id, l); }
          break;
        } catch (e) {
          // Our box was renewed since the page opened: read the new key and seal once more.
          if ((e as ApiError).status !== 409 || tries) throw e;
          const now = await call<ClientBox>('secretbox'); setD(now);
          if (!now.box || now.box.id === box.id) throw e;
          box = now.box;
        }
      }
      sendKey.current = ''; setUser(''); setSecret(''); setNote(''); setShow(false); setLabel(''); setDone(l);
    } catch (e) { if ((e as ApiError).status !== 401) setErr(e instanceof ApiError ? e.message : "This browser couldn't lock it. Please try another browser, or write to us."); }
    finally { setBusy(false); }
  };

  const sent = d?.sent ?? [], many = projects.length > 1;
  if (embed) return <div className="sl sl-embed">
    {fail ? <p className="err" role="alert">{fail}</p> : !d ? <p className="soft" role="status">One moment.</p>
      : !d.box || !chosen ? <p className="soft">Our login box isn't set up yet. Please don't type a password anywhere on this site.</p>
      : <form className="sl-form" noValidate onSubmit={(e) => { e.preventDefault(); send(); }}>
        <p className="sl-lock"><Icon n="lock" /><span>Locked on this device before it's sent. Only Alex can open it, once, and then it deletes itself.</span></p>
        <div className="sl-f"><label htmlFor="sl-for">What it's for</label><input id="sl-for" value={label} maxLength={LIMITS.label} placeholder="App Store test account" onChange={(e) => { setLabel(e.target.value); setErr(''); }} {...QUIET} /></div>
        <div className="sl-f"><label htmlFor="sl-user">Username or email</label><input id="sl-user" value={user} maxLength={LIMITS.user} onChange={(e) => { setUser(e.target.value); setErr(''); }} {...QUIET} /></div>
        <div className="sl-f"><label htmlFor="sl-secret">Password or secret</label><div className="sl-pass"><input id="sl-secret" type={show || DOTS ? 'text' : 'password'} className={show ? '' : 'sl-hide'} value={secret} maxLength={LIMITS.secret} onChange={(e) => { setSecret(e.target.value); setErr(''); }} aria-describedby="sl-e" {...QUIET} /><button type="button" className="link" aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button></div></div>
        <div className="sl-f"><label htmlFor="sl-note">Note <span className="soft">(optional)</span></label><textarea id="sl-note" rows={2} value={note} maxLength={LIMITS.note} onChange={(e) => { setNote(e.target.value); setErr(''); }} {...QUIET} /></div>
        <p className="err" id="sl-e" role="alert">{err}</p>
        <div className="acts"><Go type="submit" icon="lock" busy={busy}>Send it locked</Go><button type="button" className="link" onClick={embed.close}>Cancel</button></div>
      </form>}
  </div>;
  return <>
    <Top title="Send us a login" sub="For an account that can't invite us, like a test account for the App Store reviewers or an old host. When a service can invite us, an invite is better." back={['#access', 'Access']} />
    <div className="wide body acc sl">
      {fail ? <p className="err" role="alert">{fail}</p> : !d ? <p className="soft" role="status">One moment.</p>
        : !d.box ? <section className="sheet"><h2>Not ready yet</h2><p>Our login box isn't set up yet. Please don't type a password anywhere on this site. <a className="link" href="#messages">Write to us</a>, and we'll find another way together.</p></section>
        : !chosen ? <section className="sheet"><h2>Nothing to send yet</h2><p>Once your project has started, you can send us a login here.</p></section>
        : done ? <section className="sheet sl-done" role="status"><p className="sl-lock"><Icon n="lock" /><span><b>Sent: {done}.</b> Only Alex can open it, and it deletes itself after reading.</span></p><div className="acts"><button className="calm" onClick={() => setDone('')}><Icon n="plus" />Send another</button><a className="link" href="#access">Back to Access</a></div></section>
        : <form className="sheet sl-form" noValidate onSubmit={(e) => { e.preventDefault(); send(); }}>
          <p className="sl-lock"><Icon n="lock" /><span>Locked on this device before it's sent. Only Alex can open it, once, and then it deletes itself. Unopened, it deletes itself after {KEPT_DAYS} days.</span></p>
          {many && <div className="sl-f"><label htmlFor="sl-p">Project</label><select id="sl-p" className="sl-select" value={chosen.id} onChange={(e) => setPid(+e.target.value)}>{projects.map((p) => <option key={p.id} value={p.id}>{p.name}</option>)}</select></div>}
          <div className="sl-f"><label htmlFor="sl-for">What it's for</label><input id="sl-for" value={label} maxLength={LIMITS.label} placeholder="App Store test account" onChange={(e) => { setLabel(e.target.value); setErr(''); }} {...QUIET} /></div>
          <div className="sl-f"><label htmlFor="sl-user">Username or email</label><input id="sl-user" value={user} maxLength={LIMITS.user} onChange={(e) => { setUser(e.target.value); setErr(''); }} {...QUIET} /></div>
          <div className="sl-f"><label htmlFor="sl-secret">Password or secret</label><div className="sl-pass"><input id="sl-secret" type={show || DOTS ? 'text' : 'password'} className={show ? '' : 'sl-hide'} value={secret} maxLength={LIMITS.secret} onChange={(e) => { setSecret(e.target.value); setErr(''); }} aria-describedby="sl-e" {...QUIET} /><button type="button" className="link" aria-pressed={show} onClick={() => setShow(!show)}>{show ? 'Hide' : 'Show'}</button></div></div>
          <div className="sl-f"><label htmlFor="sl-note">Note <span className="soft">(optional)</span></label><textarea id="sl-note" rows={3} value={note} maxLength={LIMITS.note} placeholder="For example: the code comes to my phone, so text me before you sign in." onChange={(e) => { setNote(e.target.value); setErr(''); }} {...QUIET} /></div>
          <p className="err" id="sl-e" role="alert">{err}</p>
          <div className="acts"><Go type="submit" icon="lock" busy={busy}>Send it locked</Go></div>
        </form>}
      {sent.length > 0 && <section className="group"><h2>What you sent</h2><ul className="sl-sent">{sent.map((s) => <li key={s.id} className={`sl-${s.state}`}><Icon n={s.state === 'opened' ? 'check' : 'lock'} /><span><b>{s.label}</b>{many && <small>{projects.find((p) => p.id === s.project_id)?.name}</small>}<span>{WHEN[s.state](s)}</span></span></li>)}</ul></section>}
    </div>
  </>;
}

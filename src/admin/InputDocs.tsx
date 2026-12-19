import { useState, type FormEvent } from 'react';
import { CHECKIN, answerText, withProject, DocError, isAnswered, imagesOf, IMAGE_NAME, MAX_IMAGE, minutesOf, parseDoc, type AdminDoc, type AdminDocs, type Answer, type PersonDocs } from '../shared/inputdocs';
import { api, when } from './api';
import AsClient from './AsClient';
import { note, oops, refresh, useData } from './store';
import { Block, Icon, Menu, Sheet } from './ui';
import './inputdocs.css';

/**
 * Check-ins on a project's page (server/inputdocs.ts; clients read "Check-in"): make one from JSON (a Claude agent can write it, docs/redesign/INPUT-DOCS.md), add its pictures,
 * look at it as the client will, send it, see how far they are, remind them, and read what they sent, with who and when. After Send it stays as it was; a new version asks again.
 */
const BLANK = JSON.stringify({ format: 'gerz-input/1', title: 'What we need to start', questions: [
  { id: 'style', kind: 'choice', title: 'Which direction feels right?', tldr: 'The look of the whole site. We build on it from here.', options: [{ id: 'calm', title: 'Calm', text: 'Lots of white, one accent color', recommended: true }, { id: 'bold', title: 'Bold', text: 'Big type, strong colors' }] },
  { id: 'duns', kind: 'need', title: 'Your D-U-N-S number', tldr: 'Apple asks for it before your app can be published.', field: { type: 'number', placeholder: '12 345 6789' }, guide: [{ text: 'Open the D-U-N-S lookup on Apple\'s site.', link: 'https://developer.apple.com/enroll/duns-lookup/' }, { text: 'Search for your company and copy the nine digits.' }] },
] }, null, 2);
const STATE = (d: AdminDoc) => (d.status === 'draft' ? 'Draft' : d.status === 'done' ? (d.seen_at ? 'Answered' : 'New answers') : d.done ? `${d.done} of ${d.total} answered` : d.opened_at ? 'Opened' : 'Sent');
const asB64 = (f: File) => new Promise<string>((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(',')[1] ?? ''); r.onerror = () => no(new Error(`${f.name} could not be read.`)); r.readAsDataURL(f); });
/** A file's name as the document names pictures: plain letters, digits, dots and dashes. */
const plainName = (s: string) => s.replace(/\s+/g, '-').replace(/[^\w.-]/g, '').replace(/^[^A-Za-z0-9]+/, '');
/** "1 question", "7 questions". */
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
const copy = (s: string, said = 'Copied') => navigator.clipboard.writeText(s).then(() => note(said), () => note('Copying is blocked in this browser.', { bad: true }));

export function InputDocs({ id, name }: { id: number; name: string }) {
  const path = `admin/inputdocs/project/${id}`, { data: d } = useData<AdminDocs>(path, 60_000), [edit, setEdit] = useState<AdminDoc | 'new' | null>(null), [read, setRead] = useState<AdminDoc | null>(null), [look, setLook] = useState<AdminDoc | null>(null), [busy, setBusy] = useState(0), [mail, setMail] = useState<AdminDoc | null>(null), [both, setBoth] = useState(false);
  if (!d) return null;
  const act = async (doc: AdminDoc, what: string, said: string) => { setBusy(doc.id); try { await api(`admin/inputdocs/${doc.id}/${what}`, {}); refresh(); note(said); } catch (e) { oops(e); } finally { setBusy(0); } };
  const together = async () => { setBusy(-1); try { await api(`admin/inputdocs/person/${d.person.id}/send`, { ids: d.person.draft_ids ?? [] }); refresh(); note(`${name} got one email with ${d.person.drafts} check-ins`); } catch (e) { oops(e); } finally { setBusy(0); } };
  const open = (doc: AdminDoc) => { setRead(doc); if (doc.status === 'done' && !doc.seen_at) api(`admin/inputdocs/${doc.id}/seen`, {}).then(refresh, () => {}); };
  return <Block title="Check-ins" count={d.docs.length} className="indocs" act={<button className="txt" onClick={() => setEdit('new')}>New</button>}>
    {!d.docs.length ? <p className="quiet-line">When you need answers or things from {name}, make a check-in: one question per screen, they press Send, you get everything here. Paste a JSON check-in, or start from an example.</p>
      : <>{(d.person.drafts ?? 0) >= 2 && d.docs.some((x) => x.status === 'draft') && <p className="id-together">{name} has {d.person.drafts} check-in drafts on their projects. <button className="go small" disabled={busy === -1} onClick={together}>Send {d.person.drafts} check-ins in one email</button><button className="btn small" onClick={() => setBoth(true)}>Preview email</button></p>}
      <ul className="id-list">{d.docs.map((x) => <li key={x.id} className={`id-${x.status}${x.status === 'done' && !x.seen_at ? ' fresh' : ''}`}>
        <div className="id-top"><button className="id-title" onClick={() => (x.status === 'draft' ? setEdit(x) : open(x))}><b>{x.title}{x.version > 1 && <small> v{x.version}</small>}</b>
          <small>{x.status === 'done' ? `Sent ${when(x.sent_at!)}${x.sends.at(-1)?.name ? ` by ${x.sends.at(-1)!.name}` : ''}` : x.status === 'open' ? `Emailed ${when(x.emailed_at!)}${x.reminded_at ? `, reminded ${when(x.reminded_at)}` : ''}${x.opened_at ? `, opened ${when(x.opened_at)}` : ', not opened yet'}` : `${count(x.total, 'question')}, about ${minutesOf(x.doc)} min`}</small></button>
          <span className={`id-state ${x.status}${x.status === 'done' && !x.seen_at ? ' fresh' : ''}`}>{STATE(x)}</span></div>
        {x.status !== 'draft' && <span className="id-bar" role="img" aria-label={`${x.done} of ${x.total} answered`}><i style={{ transform: `scaleX(${x.total ? x.done / x.total : 0})` }} /></span>}
        {x.missing.length > 0 && x.status !== 'done' && <p className="id-warn"><Icon n="alert" s={16} />Pictures to upload: {x.missing.join(', ')}</p>}
        <div className="id-acts">
          {x.status === 'draft' && <><button className="go small" disabled={busy === x.id || x.missing.length > 0} onClick={() => act(x, 'send', `${name} got an email about it`)}>Send</button><button className="btn small" onClick={() => setMail(x)}>Preview email</button><button className="btn small" onClick={() => setEdit(x)}>Edit</button></>}
          {x.status === 'open' && <><button className="btn small" onClick={() => open(x)}>Answers so far</button><button className="btn small" disabled={busy === x.id} onClick={() => act(x, 'remind', `${name} got a reminder`)}>Remind</button><button className="btn small" onClick={() => setEdit(x)}>Edit</button></>}
          {x.status === 'done' && <><button className={x.seen_at ? 'btn small' : 'go small'} onClick={() => open(x)}>Read answers</button><button className="btn small" disabled={busy === x.id} onClick={() => act(x, 'version', 'A new version is ready to edit')}>New version</button></>}
          <button className="btn small" onClick={() => setLook(x)}><Icon n="shown" s={16} />Preview</button>
          {x.status !== 'done' && <Menu label={`More for ${x.title}`} items={[{ v: 'json', label: 'Copy JSON' }, { v: 'remove', label: 'Remove', hint: x.status === 'open' ? 'Only before they answer' : undefined }]} choose={(v) => (v === 'json' ? copy(JSON.stringify(x.doc, null, 2), 'The JSON is copied') : act(x, 'remove', 'Removed'))}><Icon n="more" /></Menu>}
        </div>
      </li>)}</ul></>}
    {edit && <Editor key={edit === 'new' ? 0 : edit.id} doc={edit === 'new' ? null : edit} project={id} close={() => setEdit(null)} />}
    {read && <Answers doc={d.docs.find((x) => x.id === read.id) ?? read} name={name} close={() => setRead(null)} />}
    {mail && <MailLook path={`admin/inputdocs/${mail.id}/email`} close={() => setMail(null)} />}
    {both && <MailLook path={`admin/inputdocs/person/${d.person.id}/email/${(d.person.draft_ids ?? []).join(',')}`} close={() => setBoth(false)} />}
    {look && <AsClient id={d.person.id} name={name} at={`checkin/${look.id}`} close={() => setLook(null)} />}
  </Block>;
}

/**
 * On the client's page (Alex #254): when two or more check-in drafts wait on their projects, they go out together, in one email and one sitting.
 * Each stays with its own project, where its own Send still works. Only the drafts with their pictures go; the server checks each one again.
 */
export function CheckInsTogether({ person, name }: { person: number; name: string }) {
  const { data: d } = useData<PersonDocs>(`admin/inputdocs/person/${person}`, 60_000), [busy, setBusy] = useState(false), [mail, setMail] = useState(false);
  if (!d || d.drafts.length < 2) return null;
  const ready = d.drafts.filter((x) => !x.missing.length), n = ready.length;
  const send = async () => { setBusy(true); try { await api(`admin/inputdocs/person/${person}/send`, { ids: ready.map((x) => x.id) }); refresh(); note(`${name} got one email with ${n} check-ins`); } catch (e) { oops(e); } finally { setBusy(false); } };
  return <Block title="Check-ins" count={d.drafts.length} className="indocs together">
    <ul className="id-list">{d.drafts.map((x) => <li key={x.id} className="id-draft"><div className="id-top"><a className="id-title" href={`#project/${x.project_id}`}><b>{withProject(x.on, x.title, x.project)}</b><small>{x.total} {x.total === 1 ? 'question' : 'questions'}, about {x.minutes} min</small></a><span className="id-state draft">Draft</span></div>
      {x.missing.length > 0 && <p className="id-warn"><Icon n="alert" s={16} />Pictures to upload: {x.missing.join(', ')}</p>}</li>)}</ul>
    <div className="id-acts">{n >= 2 ? <><button className="go small" disabled={busy} onClick={send}>Send {n} check-ins in one email</button><button className="btn small" onClick={() => setMail(true)}>Preview email</button></> : <p className="quiet-line">Upload their pictures first, then they can go together.</p>}</div>
    {d.open.length > 0 && <p className="quiet-line">Open already: {d.open.map((x) => withProject(x.on, x.title, x.project)).join(' · ')}. Remind sends one email for all of them.</p>}
    {mail && <MailLook path={`admin/inputdocs/person/${person}/email/${ready.map((x) => x.id).join(',')}`} close={() => setMail(false)} />}
  </Block>;
}

/** The JSON of a check-in, checked as it is typed with the same rules as the server, and its pictures. */
function Editor({ doc, project, close }: { doc: AdminDoc | null; project: number; close: () => void }) {
  const [text, setText] = useState(doc ? JSON.stringify(doc.doc, null, 2) : ''), [busy, setBusy] = useState(false), [files, setFiles] = useState<File[]>([]);
  const check = (() => { if (!text.trim()) return { err: '', doc: null }; try { return { err: '', doc: parseDoc(text) }; } catch (e) { return { err: e instanceof DocError ? e.message : String(e), doc: null }; } })();
  const named = new Set([...(doc?.images.map((i) => i.name) ?? []), ...files.map((f) => plainName(f.name))]), need = check.doc ? imagesOf(check.doc) : [], lack = need.filter((n) => !named.has(n));
  const save = async (e: FormEvent) => {
    e.preventDefault(); if (!check.doc) return; setBusy(true);
    try {
      const page = doc ? await api<AdminDocs>(`admin/inputdocs/${doc.id}`, { doc: check.doc }) : await api<AdminDocs>(`admin/inputdocs/project/${project}`, { doc: check.doc });
      const target = doc?.id ?? page.docs.reduce((m, x) => Math.max(m, x.id), 0);
      for (const f of files) {
        const n = plainName(f.name);
        if (!IMAGE_NAME.test(n)) { note(`${f.name}: a picture must be PNG, JPG, WebP or GIF.`, { bad: true }); continue; }
        if (f.size > MAX_IMAGE) { note(`${f.name} is larger than 3 MB. Make it smaller first.`, { bad: true }); continue; }
        await api(`admin/inputdocs/${target}/images`, { name: n, data: await asB64(f) });
      }
      refresh(); note(doc ? 'Saved' : 'The check-in is a draft. Preview it, then Send'); close();
    } catch (x) { oops(x); } finally { setBusy(false); }
  };
  return <Sheet title={doc ? `Edit: ${doc.title}` : `New ${CHECKIN.toLowerCase()}`} close={close} wide><form className="form id-edit" onSubmit={save}>
    <p className="said wide">Paste the JSON a Claude agent wrote (format: docs/redesign/INPUT-DOCS.md), or <button type="button" className="txt" onClick={() => setText(BLANK)}>start from an example</button>.{doc?.status === 'open' && ' They see the change the next time they open it; answers to questions you keep stay.'}</p>
    <label className="f wide"><span>JSON</span><textarea className="id-json" value={text} onChange={(e) => setText(e.target.value)} spellCheck={false} autoCapitalize="off" autoComplete="off" rows={16} aria-invalid={!!check.err} data-first /></label>
    {check.err ? <p className="id-err wide" role="alert">{check.err}</p> : check.doc && <p className="id-ok wide"><Icon n="check" s={16} />{count(check.doc.questions.length, 'question')} ({count(check.doc.questions.filter((x) => x.kind === 'choice').length, 'choice')}, {count(check.doc.questions.filter((x) => x.kind === 'need').length, 'need')}), about {minutesOf(check.doc)} min.</p>}
    <div className="f wide"><span>Pictures<small>Named as in the JSON. PNG, JPG, WebP or GIF, up to 3 MB each. Never links to other sites.</small></span>
      <input type="file" multiple accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => setFiles([...files, ...[...(e.target.files ?? [])]])} />
      {(need.length > 0 || files.length > 0) && <ul className="id-pics">{[...new Set([...need, ...files.map((f) => plainName(f.name))])].map((n) => <li key={n} className={named.has(n) ? 'ok' : 'lack'}><Icon n={named.has(n) ? 'check' : 'alert'} s={15} />{n}{!need.includes(n) && <small> not used</small>}</li>)}</ul>}
      {lack.length > 0 && <small className="id-lack">Still missing: {lack.join(', ')}. You can save now and add them later; it can't be sent before.</small>}</div>
    <footer><i /><button type="button" className="btn" onClick={close}>Cancel</button><button className="go" disabled={busy || !check.doc}>{busy ? 'One moment…' : doc ? 'Save' : 'Make the draft'}</button></footer>
  </form></Sheet>;
}

/** What they sent (or have answered so far), with who and when, and one tap to copy it all for Claude. */
function Answers({ doc, name, close }: { doc: AdminDoc; name: string; close: () => void }) {
  const sent = doc.sends.at(-1), text = [`${CHECKIN}: ${doc.title} (v${doc.version}) for ${name}`, doc.status === 'done' ? `Sent ${when(doc.sent_at!)}${sent?.name ? ` by ${sent.name}` : ''}` : `Not sent yet: ${doc.done} of ${doc.total} answered`, '',
    ...doc.doc.questions.map((x) => `${x.title}\n${answerText(x, (sent?.answers[x.id] ?? doc.answers[x.id]?.value) as Answer | undefined, !!doc.box_ready).split('\n').map((l) => `  ${l}`).join('\n')}`)].join('\n');
  return <Sheet title={doc.title} close={close} wide><div className="id-answers">
    <p className="said">{doc.status === 'done' ? <>Sent {when(doc.sent_at!)}{sent?.name && <> by <b>{sent.name}</b></>}{sent?.email && <> ({sent.email})</>}. It stays as it was sent.</> : <>Not sent yet. {doc.done} of {doc.total} answered{doc.opened_at ? `, opened ${when(doc.opened_at)}` : ''}.</>}</p>
    <ol>{doc.doc.questions.map((x, i) => { const a = (doc.status === 'done' ? sent?.answers[x.id] : doc.answers[x.id]?.value) as Answer | undefined, s = doc.answers[x.id], files = a && 'files' in a ? a.files ?? [] : [];
      return <li key={x.id} className={a && isAnswered(x, a, !!doc.box_ready) ? 'ok' : 'open'}><span className="id-n">{i + 1}</span><div><b>{x.title}</b><p className="id-said">{answerText(x, a, !!doc.box_ready)}</p>
        {files.length > 0 && <p className="id-files">{files.map((f) => <a key={f.id} className="txt" href={`/api/admin/project-files/${f.id}`} target="_blank" rel="noreferrer">{f.name}</a>)}</p>}
        {s && <small>{s.by}, {when(s.at)}</small>}</div></li>; })}</ol>
    <footer className="id-foot"><button className="btn" onClick={() => copy(text, 'Copied for Claude')}><Icon n="copy" s={16} />Copy for Claude</button><button className="go" onClick={close}>Done</button></footer>
  </div></Sheet>;
}

/**
 * The email Send will send, exactly: who gets it, the subject and the email itself (server/inputdocs.ts builds it with the same letter; nothing is sent here).
 * `path`: one check-in's (`<id>/email`), or the one email of Send together (`person/<id>/email/<ids>`, the very drafts its Send names).
 */
function MailLook({ path, close }: { path: string; close: () => void }) {
  const { data: m, fail } = useData<{ to: string | null; subject: string; html: string; text: string }>(path);
  return <Sheet title="The email they get" close={close} wide><div className="id-mail">
    {fail ? <p className="id-err" role="alert">{fail}</p> : !m ? <p className="said">One moment…</p> : <>
      <dl><dt>To</dt><dd>{m.to ?? 'No email address yet. Add it on their page before Send.'}</dd><dt>Subject</dt><dd><b>{m.subject}</b></dd></dl>
      <iframe title={`The email: ${m.subject}`} sandbox="" srcDoc={m.html} />
      <details className="id-plain"><summary>Plain text</summary><pre>{m.text}</pre></details></>}
    <footer className="id-foot"><button className="go" onClick={close}>Done</button></footer>
  </div></Sheet>;
}

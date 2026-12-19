import { useEffect, useState } from 'react';
import { bare, bytes, fileUrl, near, web } from './api';
import { linkOf, TryIt } from './cards';
import { isLive, thing, type Deliv } from './logic';
import { Empty, Fits, Go, Icon, Pick, Row, Top, Uploads, Words, usePortal, useUploads, type IconName } from './ui';

/** Everything the client receives, and the files that go back and forth. */
/** `files`: they came to send something, from an email or another page, so that part is what they see first. */
export default function Yours({ at, files: sending }: { at: number; files?: boolean }) {
  const { project, reload } = usePortal(), p = project!, live = isLive(p), name = thing(p), up = useUploads(p.id, reload), [all, setAll] = useState(false);
  const url = web(p.url), admin = web(p.admin_url), pre = web(p.preview_url), wait = p.deliverables.filter((d) => d.status === 'ready'), fix = p.deliverables.filter((d) => d.status === 'changes'), ok = p.deliverables.filter((d) => d.status === 'accepted');
  const guides = ok.filter((d) => d.kind === 'guide'), got = ok.filter((d) => d.kind !== 'guide'), files = [...p.files].sort((a, b) => +new Date(b.created_at) - +new Date(a.created_at)), shown = all ? files : files.slice(0, 6);
  useEffect(() => { if (!sending) return; const h = document.getElementById('files'); h?.scrollIntoView({ block: 'start' }); h?.focus({ preventScroll: true }); }, [sending]);
  return <>
    <Top title={live ? `Your ${name} is live.` : `Your ${name}`} sub={live ? (p.live_on ? `Since ${near(p.live_on)}. Here is how to change things.` : 'Here is how to change things.') : p.deliverables.length ? "What's ready to open, try and keep." : undefined} />
    <div className="wide body two">
      <div>
        {live && <section className="sheet hand">
          {url && <a className="address" href={url} target="_blank" rel="noreferrer"><span>{bare(url)}</span><Icon n="out" /></a>}
          <h2 className="sr">How to change things</h2>
          <ol>
            {admin && <li><h3>Change it yourself</h3><p>Your admin is the place to change things by yourself, whenever you like.</p><a className="calm" href={admin} target="_blank" rel="noreferrer"><Icon n="gear" />Open your admin</a></li>}
            <li><h3>{admin ? 'Or ask us' : 'Ask us'}</h3><p>Tell us in your own words what should be different. {p.care ? 'Small changes are included in your care. If it is a bigger one, we tell you the price first.' : 'If it costs something, we tell you the price first.'}</p><Go href="#changes">Ask for a change</Go></li>
          </ol>
        </section>}
        {wait.length > 0 && <section className="group"><h2>{wait.length === 1 ? 'Ready for you to try' : `${wait.length} things are ready to try`}</h2>{wait.map((d, i) => <div className={`sheet${d.id === at ? ' lit' : ''}`} key={d.id}><TryIt d={d} p={p} quiet={i > 0 || sending} /></div>)}</section>}
        {fix.length > 0 && <section className="group"><h2>We're changing these</h2>{fix.map((d) => <div className="sheet" key={d.id}><h3>{d.title}</h3>{d.answer && <blockquote><b>You wrote{d.answered_at ? ` ${near(d.answered_at)}` : ''}</b><br />{d.answer}</blockquote>}<p>We'll show it to you again when it's ready.</p></div>)}</section>}
        {guides.length > 0 && <section className="group"><h2>How things work</h2>{guides.map((d) => <details className="fold" key={d.id} open={d.id === at || undefined}><summary><span>{d.title}</span><Icon n="down" /></summary><Words text={d.note} />{linkOf(d) && <p><a className="link" href={linkOf(d)!} {...(d.file_id ? {} : { target: '_blank', rel: 'noreferrer' })}>{d.file_id ? 'Download it' : 'Open it'}</a></p>}</details>)}</section>}
        {got.length > 0 && <section className="group"><h2>You approved</h2><div className="rows">{got.map((d) => <Got key={d.id} d={d} />)}</div></section>}
        {!p.deliverables.length && !live && <Empty icon={p.kind === 'app' ? 'phone' : 'window'} title="Nothing to open yet."><p>We'll email you when there's something to see.</p>{pre && <a className="link" href={pre} target="_blank" rel="noreferrer">See it as it is today</a>}</Empty>}
        {p.deliverables.length > 0 && pre && !live && <div className="rows"><Row out href={pre} icon="window" title="See it as it is today" text="Still being built, so expect loose ends" /></div>}
      </div>
      <aside><section className="group files"><h2 id="files" tabIndex={-1}>{sending ? 'Send photos and files' : 'Files'}</h2>
        <Uploads up={up} />
        {files.length ? <><ul>{shown.map((f) => <li key={f.id}><a href={fileUrl(f.id)}><Thumb id={f.id} type={f.type} /><span className="t"><b>{f.name}</b><span>{f.by === 'me' ? 'From Alex' : 'From you'}, {near(f.created_at)}, {bytes(f.size)}</span></span></a></li>)}</ul>{files.length > shown.length && <button className="link" onClick={() => setAll(true)}>Show all {files.length}</button>}</> : !up.list.length && <p className="soft">Everything you send stays here.</p>}
        <Pick amber={sending} onFiles={up.add}>Send photos or files</Pick><Fits />
      </section></aside>
    </div>
  </>;
}
const Got = ({ d }: { d: Deliv }) => { const href = linkOf(d), icon: IconName = d.kind === 'file' ? 'file' : 'window'; return href ? <Row out={!d.file_id} href={href} icon={icon} title={d.title} text={d.answered_at ? `Approved ${near(d.answered_at)}` : 'Approved'} /> : <div className="row"><Icon n={icon} /><span className="t"><b>{d.title}</b><span>Approved</span></span></div>; };
export function Thumb({ id, type }: { id: number; type: string }) {
  const [ok, setOk] = useState(/^image\//.test(type));
  return <span className="thumb">{ok ? <img src={fileUrl(id)} alt="" loading="lazy" onError={() => setOk(false)} /> : <Icon n={/^image\//.test(type) ? 'image' : 'file'} />}</span>;
}

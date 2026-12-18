import { useRef, useState } from 'react';
import { api } from './api';
import { note, oops, refresh, useData } from './store';
import { since } from './time';
import { Area, Icon } from './ui';

/**
 * "Transcript" on the call sheet (#193): the words of the call, pasted or from a .txt, .vtt or .docx file (Google Meet saves a Google Doc: File, Download, .docx or .txt).
 * Kept with the estimate for Alex alone (server/transcripts.ts). The prompt for Claude and the analysis after the call read it, trimmed with a note when it is long;
 * the email, the PDF and the client's page never do. Closed until opened, so it stays out of sight when Alex shares the sheet.
 */
interface T { id: number; text: string; source: string; name: string; chars: number; updated_at: string; estimate_id: number | null }
const FROM: Record<string, string> = { paste: 'pasted', txt: 'from a text file', vtt: 'from captions', docx: 'from a Word file', meet: 'from Google Meet' };

export default function Transcript({ person, estimate }: { person: number; estimate: number | null }) {
  const path = `admin/transcripts?person=${person}${estimate ? `&estimate=${estimate}` : ''}`, { data } = useData<{ transcript: T | null }>(path), t = data?.transcript ?? null;
  const [open, setOpen] = useState(false), [text, setText] = useState<string | null>(null), [busy, setBusy] = useState(false), file = useRef<HTMLInputElement>(null);
  const send = async (body: object) => {
    setBusy(true);
    try { const r = await api<{ transcript: T }>('admin/transcripts', { person_id: person, estimate_id: estimate, ...body }); note(`Transcript saved: ${r.transcript.chars.toLocaleString('en-US')} characters`); setText(null); refresh(); }
    catch (e) { oops(e); }
    setBusy(false);
  };
  const upload = (f: File | undefined) => {
    if (!f) return;
    if (f.size > 3_000_000) return note('That file is larger than 3 MB. Copy the text and paste it instead.', { bad: true });
    const r = new FileReader();
    r.onload = () => { const data = String(r.result).split(',')[1] ?? ''; send({ file: { name: f.name, data } }); };
    r.onerror = () => note("That file couldn't be read.", { bad: true });
    r.readAsDataURL(f);
    if (file.current) file.current.value = '';
  };
  const remove = async () => { if (!t) return; setBusy(true); try { await api(`admin/transcripts/${t.id}/remove`, {}); note('Transcript removed'); refresh(); } catch (e) { oops(e); } setBusy(false); };
  const status = t ? `${t.chars.toLocaleString('en-US')} characters, ${FROM[t.source] ?? t.source}${t.name ? ` (${t.name})` : ''}, ${since(t.updated_at)}${t.estimate_id === null && estimate ? '. It goes with this estimate' : ''}` : 'None yet.';
  return (
    <section className="ws-block ws-transcript" aria-label="Transcript, only for you">
      <header><h2><Icon n="hidden" s={18} />Transcript</h2><button type="button" className="txt" aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Close' : t ? 'Show' : 'Add'}</button></header>
      <p className="soft">{status}</p>
      {open && <>
        <p className="soft">Only you see it. It goes into the analysis after the call and the prompt for Claude, never into the email, the PDF or their page. From Google Meet: open the transcript, then File, Download, .docx or .txt.</p>
        <Area value={text ?? t?.text ?? ''} min={6} maxLength={400_000} aria-label="The transcript" placeholder="Paste the transcript here" onChange={(e) => setText(e.target.value)} />
        <div className="actions">
          <button type="button" className="go" disabled={busy || text === null || !text.trim()} onClick={() => send({ text })}>{busy ? 'Saving…' : 'Save'}</button>
          <label className="btn"><Icon n="file" s={18} />Upload .txt, .vtt or .docx<input ref={file} type="file" className="hush" accept=".txt,.vtt,.srt,.docx,text/plain,text/vtt,application/vnd.openxmlformats-officedocument.wordprocessingml.document" disabled={busy} onChange={(e) => upload(e.target.files?.[0])} /></label>
          {t && <button type="button" className="btn bad" disabled={busy} onClick={remove}><Icon n="trash" s={18} />Remove</button>}
        </div>
      </>}
    </section>
  );
}

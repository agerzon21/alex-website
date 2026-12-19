import { useLayoutEffect, useRef, useState } from 'react';
import { Icon, PHONE, Seg, useMedia } from './ui';
import './asclient.css';

/**
 * "See their portal": the client's real portal, read only, over the admin. The page inside is the portal itself (/as-client, src/portal/api.ts `AS`), so it shows exactly
 * what they see. It reads with Alex's own sign-in through admin/as/<person> (server/portal.ts `asClient`): no session or cookie for the client, nothing marked as seen or read,
 * nothing kept on this device, and every button that would send something says so instead. The server refuses any write there as well.
 */
export default function AsClient({ id, name, close, at }: { id: number; name: string; close: () => void; /** A page of the portal to open on, such as 'checkin/12' (InputDocs.tsx). */ at?: string }) {
  const el = useRef<HTMLDialogElement>(null), phone = useMedia(PHONE), [size, setSize] = useState<'computer' | 'phone'>('computer'), shut = useRef(close); shut.current = close;
  useLayoutEffect(() => { const d = el.current!; d.showModal(); d.querySelector<HTMLElement>('.asbar .btn')?.focus(); return () => d.close(); }, []);
  // No form leaves it and it can't lead the admin's own tab away (sandbox); links to the live site open in a tab of their own. Escape inside the portal closes it too. The page is our own, so it can be listened to.
  const heard = (f: HTMLIFrameElement) => { try { f.contentWindow?.addEventListener('keydown', (e) => { if (e.key === 'Escape') shut.current(); }); } catch { /* not loaded */ } };
  return (
    <dialog ref={el} className="asclient" aria-label={`${name}'s portal, read only`} onCancel={(e) => { e.preventDefault(); close(); }}>
      <div className="asbar">
        <Icon n="shown" s={20} />
        <p><b>You're viewing as {name}, read only.</b> <span>Nothing you press here is sent or saved.</span></p>
        {!phone && <Seg label="Size" value={size} items={[['computer', 'Computer'], ['phone', 'Phone']]} set={setSize} />}
        <button type="button" className="btn" onClick={close}>Close</button>
      </div>
      <div className={`asframe${!phone && size === 'phone' ? ' small' : ''}`}><iframe src={`/as-client?p=${id}${at && /^[a-z-]+(\/\d+)?$/.test(at) ? `#${at}` : ''}`} title={`${name}'s portal, as they see it`} sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox allow-downloads" onLoad={(e) => heard(e.currentTarget)} /></div>
    </dialog>
  );
}

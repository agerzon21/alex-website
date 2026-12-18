import { CHATS, type Chat } from '../shared/chats';
import { useData } from './store';
import { shortDay, since } from './time';
import { Block } from './ui';

interface State { on: boolean; why?: string; number?: string; name?: string; /** WhatsApp: whether a prepared sentence can go out after the 24 hours. */ ask?: boolean; /** Instagram: until when its key works, and when it was last renewed. */ until?: string | null; renewed?: string | null; heard: string | null }
const TRY: Record<Chat, string> = { whatsapp: 'Write to this number from your phone to try it.', instagram: 'Write to it from another account to try it.' };
/** On the assistant's page, but only once a key for it is there (server/whatsapp.ts, server/instagram.ts). */
export function ChatState({ of }: { of: Chat }) {
  const { data: d, fail } = useData<State>(`admin/${of}`);
  return <Block title={CHATS[of]}><p role="status">{d ? d.on ? <><b>Connected.</b> {[d.number, d.name].filter(Boolean).join(', ')}</> : <><b>{d.heard ? 'Not working.' : 'Not connected.'}</b> {d.why}</> : fail || 'Asking Meta…'}</p>
    {d && <p className="quiet-line">{d.heard ? `The last message came in ${since(d.heard)}.` : d.on ? `Nothing has come in yet. ${TRY[of]}` : ''}{d.on && of === 'whatsapp' && !d.ask && ' After 24 hours without an answer you can only write them an email, until Meta has approved a prepared sentence.'}{d.on && of === 'instagram' && ` After 24 hours without an answer you can only write them an email, or answer in the Instagram app.${d.until ? ` The key ${d.renewed ? `was renewed on ${shortDay(d.renewed.slice(0, 10))} and ` : ''}is good until ${shortDay(d.until.slice(0, 10))}. It renews itself.` : ''}`}</p>}</Block>;
}

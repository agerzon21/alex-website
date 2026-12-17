import { useData } from './store';
import { since } from './time';
import { Block } from './ui';

interface State { on: boolean; why?: string; number?: string; name?: string; /** Whether a prepared sentence can go out after the 24 hours. */ ask?: boolean; heard: string | null }
/** On the assistant's page, but only once a key for WhatsApp is there (server/whatsapp.ts). */
export function WhatsApp() {
  const { data: d, fail } = useData<State>('admin/whatsapp');
  return <Block title="WhatsApp"><p role="status">{d ? d.on ? <><b>Connected.</b> {[d.number, d.name].filter(Boolean).join(', ')}</> : <><b>Not connected.</b> {d.why}</> : fail || 'Asking Meta…'}</p>
    {d && <p className="quiet-line">{d.heard ? `The last message came in ${since(d.heard)}.` : d.on ? 'Nothing has come in yet. Write to this number from your phone to try it.' : ''}{d.on && !d.ask && ' After 24 hours without an answer you can only write them an email, until Meta has approved a prepared sentence.'}</p>}</Block>;
}

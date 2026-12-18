import { Sign } from '../site/Ways';
import type { Way } from '../shared/contact';
import './chan.css';

/** The site's own colored signs (Ways.tsx), for where a message came from. The form is the pencil, an email the envelope. */
const WAY: Record<string, Way> = { whatsapp: 'whatsapp', instagram: 'instagram', email: 'mail', site: 'form', google: 'form', portal: 'mail', care: 'mail' };
export const CHAN: Record<string, string> = { whatsapp: 'WhatsApp', instagram: 'Instagram', email: 'Email', site: 'The form on your site', google: 'Google lead form', portal: 'Client portal', care: 'Care' };
/** `s`: small, as beside a message; `m`: as in the list; `l`: as in a header. */
export const Chan = ({ of, size = 'm', label = true }: { of: string; size?: 's' | 'm' | 'l'; label?: boolean }) => <span className={`chan chan-${size}`} role={label ? 'img' : undefined} aria-label={label ? CHAN[of] ?? 'Email' : undefined} title={CHAN[of] ?? 'Email'}><Sign of={WAY[of] ?? 'mail'} /></span>;

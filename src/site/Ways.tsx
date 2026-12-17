import { Arrow } from './Arrow';
import { EMAIL, QUICK, TEL, TEL_SHOWN, WAYS, type Way } from '../shared/contact';

/** Signs everybody knows from their own phone, in the colors they have there (reach.css). */
const SIGN: Record<Way, JSX.Element> = {
  call: <path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.12.37 2.33.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1.02z" />,
  text: <path d="M12 3.2c5.6 0 10 3.6 10 8.2s-4.4 8.2-10 8.2c-1.1 0-2.2-.14-3.2-.42-1.3 1-3 1.6-5 1.7.9-.8 1.5-1.8 1.7-2.9C3.3 16.5 2 14.1 2 11.4c0-4.6 4.4-8.2 10-8.2z" />,
  whatsapp: <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 0 1-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 0 1-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 0 1 2.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0 0 12.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 0 0 5.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 0 0-3.48-8.413z" />,
  instagram: <g className="line"><rect x="3" y="3" width="18" height="18" rx="5.400" /><circle cx="12" cy="12" r="4.200" /><path d="M16.9 7.1v.01" /></g>,
  mail: <><rect x="2" y="4.500" width="20" height="15" rx="3" /><path className="flap" d="m3.5 7 8.5 6.5L20.5 7" /></>,
  form: <g className="line"><path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19z" /><path d="m14.5 6 3.5 3.5" /></g>,
};
export const Sign = ({ of }: { of: Way }) => <i className={`sign is-${of}`} aria-hidden><svg viewBox="0 0 24 24">{SIGN[of]}</svg></i>;
/** Only where a script runs and the browser lets it copy (reach.ts). */
const Copy = ({ what, name }: { what: 'tel' | 'mail'; name: string }) => <button type="button" className="copy" data-copy={what} data-text={what === 'tel' ? TEL_SHOWN : EMAIL} aria-label={`Copy ${name}`}><span>Copy</span><span>Copied</span></button>;

/**
 * The ways to reach Alex as they look on a phone's home screen. A finger gets a button for each. A mouse gets the number and the address to read and copy instead, because a computer rarely calls or texts.
 * `only` keeps a few of them. `start` is where the form stands.
 */
export function Ways({ only, start = '/#start', rows = false }: { only?: Way[]; start?: string; /** Lines with large words instead of buttons (Reach). */ rows?: boolean }) {
  const list = WAYS.filter((w) => only?.includes(w.way) ?? w.way !== 'form'), tel = list.some((w) => w.way === 'call'), n = list.length;
  return <ul className={rows ? 'ways rows' : 'ways'} data-n={n}>
    {tel && <li className="for-mouse"><Sign of="call" /><span><b>Call or text</b><em>{TEL_SHOWN}</em></span><Copy what="tel" name="the phone number" /></li>}
    {list.map(({ way, name, shown, href }) => <li key={way} className={way === 'call' || way === 'text' ? 'for-finger' : undefined}>
      <a href={way === 'form' ? start : href} {...(href.startsWith('https') && { target: '_blank', rel: 'noopener' })}><Sign of={way} /><span><b>{name}</b> <em>{way === 'mail' ? <>{shown.split('@')[0]}@<wbr />{shown.split('@')[1]}</> : shown}</em></span>{rows && <Arrow />}</a>{way === 'mail' && <Copy what="mail" name="the email address" />}</li>)}
  </ul>;
}

/** Calls come while Alex is at work, so it never promises that somebody picks up. `we` is for the page that goes on from the film. */
const Note = ({ we }: { we?: boolean }) => <>If nobody picks up, leave a message. {we ? 'We answer' : "You'll hear back"} within 24&nbsp;hours.</>;

/** Beside a form: every other way. */
export default function Reach({ we }: { we?: boolean }) {
  return <div className="reach" role="group" aria-label="Other ways to get in touch">
    <p className="reach-say">{TEL ? <><b>Rather talk? Call or text{we && ' us'}<span><a className="for-finger" href={`tel:${TEL}`}>{TEL_SHOWN}</a>.</span></b> <Note we={we} /></> : <b>Or just reach out directly</b>}</p>
    <Ways rows />
  </div>;
}

/** The small button in the header, always close. The browser opens and closes the card (popover), so it works on the reading pages too. Nothing as long as there is only the form and email. */
export const Quickly = () => QUICK ? <button type="button" className="quickly" aria-label={TEL ? 'Call or text' : 'Send a message'} {...{ popovertarget: 'reach-card' }}><Sign of={TEL ? 'call' : 'whatsapp'} />{TEL && <span aria-hidden>{TEL_SHOWN}</span>}</button> : null;
/** That card, with all the ways. It stands at the end of the header. */
export const Card = ({ we, start }: { we?: boolean; start?: string }) => QUICK ? <div id="reach-card" className="reach-card" role="dialog" aria-label="Get in touch" {...{ popover: 'auto' }}>
  <p className="reach-head">{TEL ? 'Rather talk?' : 'Send a message'}</p>
  {TEL && <a className="reach-tel for-finger" href={`tel:${TEL}`}>{TEL_SHOWN}</a>}
  <Ways only={WAYS.map((w) => w.way)} start={start} />
  {TEL && <p className="reach-note"><Note we={we} /></p>}
</div> : null;

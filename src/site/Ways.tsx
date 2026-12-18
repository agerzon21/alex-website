import { Arrow } from './Arrow';
import { EMAIL, ORDER, QUICK, TEL, TEL_SHOWN, WAY, type Way } from '../shared/contact';

/** Signs everybody knows from their own phone, in the colors they have there (reach.css). */
const SIGN: Record<Way, JSX.Element> = {
  call: <path d="M6.6 10.8a15 15 0 0 0 6.6 6.6l2.2-2.2a1 1 0 0 1 1-.25c1.12.37 2.33.57 3.6.57a1 1 0 0 1 1 1V20a1 1 0 0 1-1 1A17 17 0 0 1 3 4a1 1 0 0 1 1-1h3.5a1 1 0 0 1 1 1c0 1.25.2 2.45.57 3.57a1 1 0 0 1-.25 1.02z" />,
  whatsapp: <path d="M17.5 14.4c-.3-.2-1.8-.9-2.1-1-.2-.1-.4-.1-.6.2-.2.3-.8.9-1 1.1-.1.2-.3.3-.6.1-.3-.1-1.3-.5-2.4-1.5-.9-.8-1.5-1.7-1.7-2-.1-.3 0-.5.2-.6.1-.2.3-.4.4-.6.2-.1.2-.3.3-.5.1-.2.1-.3 0-.5-.1-.1-.7-1.6-.9-2.2-.3-.6-.5-.5-.7-.5-.2 0-.4 0-.6 0-.2 0-.5.1-.8.4-.2.3-1 1-1 2.5 0 1.4 1.1 2.8 1.2 3 .2.2 2.1 3.2 5.1 4.5.7.3 1.3.5 1.7.6.7.3 1.4.2 1.9.2.5-.1 1.7-.8 2-1.5.2-.7.2-1.2.1-1.4 0-.1-.2-.2-.5-.3m-5.5 7.4a9.9 9.9 0 0 1-5-1.4l-.3-.2-3.8 1 1-3.7-.2-.3a9.9 9.9 0 0 1-1.5-5.3c0-5.5 4.4-9.9 9.9-9.9 2.6 0 5.1 1 6.9 2.9a9.8 9.8 0 0 1 2.9 7c0 5.5-4.4 9.9-9.9 9.9m8.5-18.3A11.8 11.8 0 0 0 12.1 0C5.5 0 .2 5.3.2 11.9c0 2.1.5 4.1 1.5 5.9L.1 24l6.3-1.7a11.9 11.9 0 0 0 5.6 1.5h.1c6.5 0 11.8-5.3 11.8-11.9a11.8 11.8 0 0 0-3.4-8.4z" />,
  instagram: <g className="line"><rect x="1.650" y="1.650" width="20.700" height="20.700" rx="6.200" /><circle cx="12" cy="12" r="4.830" /><path d="M17.640 6.360v.01" /></g>,
  mail: <><rect x="1" y="3.750" width="22" height="16.500" rx="3.300" /><path className="flap" d="m2.650 6.500 9.350 7.150 9.350-7.150" /></>,
  linkedin: <path transform="matrix(1.2 0 0 1.2 -2.23 -2.25)" d="M20.447 20.452h-3.554v-5.569c0-1.328-.027-3.037-1.852-3.037-1.853 0-2.136 1.445-2.136 2.939v5.667H9.351V9h3.414v1.561h.046c.477-.9 1.637-1.85 3.37-1.85 3.601 0 4.267 2.37 4.267 4.91v6.276zM5.337 7.433a2.064 2.064 0 1 1 0-4.128 2.064 2.064 0 0 1 0 4.128zm1.782 13.019H3.555V9h3.564v11.452z" />,
  form: <g className="line"><path d="M4 20l1-4.5L16.5 4a2.1 2.1 0 0 1 3 0l.5.5a2.1 2.1 0 0 1 0 3L8.5 19z" /><path d="m14.5 6 3.5 3.5" /></g>,
};
export const Sign = ({ of }: { of: Way }) => <i className={`sign is-${of}`} aria-hidden><svg viewBox="0 0 24 24">{SIGN[of]}</svg></i>;
/** Only where a script runs and the browser lets it copy (reach.ts). */
const Copy = ({ what, name }: { what: 'tel' | 'mail'; name: string }) => <button type="button" className="copy" data-copy={what} data-text={what === 'tel' ? TEL_SHOWN : EMAIL} aria-label={`Copy ${name}`}><span>Copy</span><span>Copied</span></button>;

/**
 * The ways to reach Alex as they look on a phone's home screen. A finger gets a button for each. A mouse gets the number and the address to read and copy instead, because a computer rarely calls.
 * The WhatsApp number also takes calls: beside the form its card has a second button for that, or Copy with a mouse. `only` keeps a few of them, in its own order. `start` is where the form stands.
 */
export function Ways({ only, start = '/#start', rows = false }: { only?: Way[]; start?: string; /** Lines with large words instead of buttons (Reach). */ rows?: boolean }) {
  const list = (only ?? ORDER.filter((w) => w !== 'form')).map((way) => ({ way, ...WAY[way] })).filter((w) => w.href), n = list.length;
  return <ul className={rows ? 'ways rows' : 'ways'} data-n={n}>
    {list.map(({ way, name, shown, href }) => { const both = way === 'whatsapp' && !!TEL; return <li key={way} className={way === 'call' ? 'for-finger' : undefined}>
      <a href={way === 'form' ? start : href} {...(href.startsWith('https') && { target: '_blank', rel: 'noopener' })}><Sign of={way} /><span><b>{both && rows ? 'WhatsApp or call' : name}</b> <em>{way === 'mail' ? <>{shown.split('@')[0]}@<wbr />{shown.split('@')[1]}</> : shown}</em></span>{rows && !both && <Arrow />}</a>
      {both && rows && <a className="call for-finger" href={WAY.call.href} aria-label={`Call ${TEL_SHOWN}`}><Sign of="call" />Call</a>}
      {(way === 'mail' || both) && <Copy what={way === 'mail' ? 'mail' : 'tel'} name={way === 'mail' ? 'the email address' : 'the phone number'} />}</li>; })}
  </ul>;
}

/** Calls come while Alex is at work, so it never promises that somebody picks up. `we` is for the page that goes on from the film. */
const Note = ({ we }: { we?: boolean }) => <>If nobody picks up, leave a message. {we ? 'We answer' : "You'll hear back"} within 24&nbsp;hours.</>;

/** Beside a form: every other way. */
export default function Reach() {
  return <div className="reach" role="group" aria-label="Other ways to get in touch">
    <p className="reach-say"><b>Or just reach out directly</b></p>
    <Ways rows />
  </div>;
}

/** The small button in the header, always close. The browser opens and closes the card (popover), so it works on the reading pages too. Nothing as long as there is only the form and email. */
export const Quickly = () => QUICK ? <button type="button" className="quickly" aria-label={TEL ? `WhatsApp or call ${TEL_SHOWN}` : 'Send a message'} {...{ popovertarget: 'reach-card' }}><Sign of="whatsapp" />{TEL && <span aria-hidden>{TEL_SHOWN}</span>}</button> : null;
/** That card, with the quick ways and the form. It stands at the end of the header. A finger can call the large number. LinkedIn stays out, so a phone keeps one row of buttons there. */
export const Card = ({ we, start }: { we?: boolean; start?: string }) => QUICK ? <div id="reach-card" className="reach-card" role="dialog" aria-label="Get in touch" {...{ popover: 'auto' }}>
  <p className="reach-head">{TEL ? 'WhatsApp or call' : 'Send a message'}</p>
  {TEL && <a className="reach-tel for-finger" href={WAY.call.href} aria-label={`Call ${TEL_SHOWN}`}><Sign of="call" />{TEL_SHOWN}</a>}
  <Ways only={ORDER.filter((w) => w !== 'linkedin')} start={start} />
  {TEL && <p className="reach-note"><Note we={we} /></p>}
</div> : null;

import { memo, useEffect, useRef, type CSSProperties } from 'react';
import { Arrow } from './Arrow';
import { live } from './inbox';
import { dollars, RUNS } from './pricing';

const v = (o: Record<string, string | number>) => o as CSSProperties;
const CHANNELS = {
  form: ['Website form', <g key="f"><path d="M4 4.500h12v11H4zM4 8h12M6.500 10.700h7M6.500 13.200h3.500" /><path d="M6 6.300v.01M8 6.300v.01" /></g>],
  insta: ['Instagram', <g key="i"><rect x="4" y="4" width="12" height="12" rx="3.600" /><circle cx="10" cy="10" r="2.900" /><path d="M13.400 6.600v.01" /></g>],
  mail: ['Email', <g key="m"><path d="M3.500 5.500h13v9.500h-13z" fill="#fff" /><path d="m4 6 6 5 6-5" stroke="#1a56d6" /></g>],
} as const;
/** Everybody here is made up, like the salon itself (src/examples/salon). `at` is where a message floats before it glides into the inbox: across, down, and how far it leans. */
const MAIL: { name: string; from: keyof typeof CHANNELS; says: string; answer: string; at: [string, string, string] }[] = [
  { name: 'Maya', from: 'form', says: 'Is a quiet chair free on Friday?', answer: 'Hi Maya! Friday at noon is free, and the quiet chair has your name on it. Shall I hold it for you? Ines', at: ['calc(-1*var(--far))', '-1.2em', '-6deg'] },
  { name: 'Lou', from: 'insta', says: 'Can you fix a home dye job?', answer: "Hi Lou, no judgment, we see it every week. Send me a photo in daylight, and I'll tell you what we can save. Ines", at: ['var(--far)', '3.6em', '5deg'] },
  { name: 'Sam', from: 'mail', says: 'Running ten minutes late, sorry!', answer: "No rush, Sam. The kettle is on, and your chair isn't going anywhere. See you in a bit. Ines", at: ['calc(-.7*var(--far))', '9.600em', '-4deg'] },
];
const Icon = ({ children }: { children: React.ReactNode }) => <svg viewBox="0 0 20 20" aria-hidden>{children}</svg>;
const Check = () => <Icon><path d="m4 10.500 4 4L16 6" /></Icon>;

/**
 * Alex's main message, shown: messages from three places glide into one inbox, the assistant writes the answer, the owner sends it. Here the visitor can be the owner.
 * The markup is the finished picture, for everybody without JavaScript and for the reading pages, which are plain HTML. inbox.ts brings it to life, there and here.
 */
function Inbox({ start = '/#start' }: { /** Where the button at the end leads. */ start?: string }) {
  const root = useRef<HTMLElement>(null);
  useEffect(() => live(root.current!), []);
  return (
    <section ref={root} className="ib" data-step="ready" aria-labelledby="inbox-h"><div className="ib-in">
      <div className="ib-say"><h2 id="inbox-h">All your messages in one place.</h2><p>Email, Instagram and your website's form land in one inbox. An assistant learns to answer the way you do. You press send. Both come with a booking website, from {dollars(RUNS.from)}.</p></div>
      <div className="ib-box">
        <svg className="ib-hair" viewBox="0 0 400 400" preserveAspectRatio="xMidYMid slice" aria-hidden>{Array.from({ length: 10 }, (_, i) => <path key={i} d={`M${i * 48 - 30}-20q36 35 0 70${'t0 70'.repeat(5)}`} />)}</svg>
        <div className="ib-card" role="group" aria-label="An example you can try: the inbox of a salon">
          <div className="ib-top"><svg viewBox="0 0 424 92" role="img" aria-label="Curlew"><path d="M58 47Q58 53 54 56Q50 59 45 59Q40 59 37 56Q34 53 34 48Q34 45 33 43Q33 40 29 40Q27 40 26 43Q24 45 24 48Q23 51 23 53Q23 58 25 63Q27 67 30 70Q34 73 40 73Q43 73 46 71Q49 70 52 68Q54 66 55 66Q57 66 58 68Q58 69 58 71Q58 76 56 80Q53 84 49 86Q45 89 41 90Q36 92 31 92Q22 92 15 88Q8 84 4 77Q0 71 0 62Q0 52 4 44Q8 37 15 32Q23 28 32 28Q37 28 41 29Q46 30 50 33Q53 35 56 39Q58 42 58 47ZM84 92Q79 92 75 89Q71 86 69 81Q67 77 67 72V52Q67 50 67 49Q67 48 65 46Q64 45 63 44Q62 43 62 41Q62 39 63 38Q65 36 66 36L79 30Q82 30 84 29Q86 28 89 28Q91 28 92 30Q94 31 94 34V66Q94 67 94 69Q95 71 96 72Q97 74 99 74Q101 74 103 73Q104 72 106 70V52Q106 50 105 49Q105 48 103 46Q102 45 101 44Q100 43 100 41Q100 39 101 38Q103 36 105 36L118 30Q120 30 122 29Q124 28 127 28Q129 28 131 30Q132 31 132 34V72Q132 74 132 76Q132 77 133 79Q135 80 136 81Q137 82 137 85Q137 87 136 89Q134 90 131 90H118Q114 90 110 87Q107 83 107 79Q104 82 100 85Q96 88 92 90Q88 92 84 92ZM174 55V72Q174 76 175 77Q176 78 179 79Q182 79 184 80Q186 81 186 85Q186 87 184 89Q183 90 180 90H149Q147 90 145 89Q144 87 144 85Q144 83 144 82Q145 80 146 80Q147 79 148 77Q149 76 149 73V52Q149 49 148 48Q147 47 146 46Q145 45 144 44Q143 43 143 41Q143 39 144 38Q146 36 148 36L162 30Q164 29 165 29Q167 28 168 28Q170 28 171 30Q172 31 173 33Q173 35 173 37Q173 38 174 39Q174 40 174 41Q176 36 180 32Q183 28 190 28Q195 28 197 30Q200 33 201 36Q203 40 203 44Q203 48 202 52Q201 55 198 57Q196 60 191 60Q186 60 184 58Q182 57 181 54Q180 52 180 50Q180 48 180 46Q180 45 178 45Q176 45 175 47Q175 49 175 52Q174 54 174 55ZM233 2Q236 2 237 4Q238 5 238 7V72Q238 74 238 76Q239 77 240 79Q241 80 243 81Q244 82 244 85Q244 87 242 89Q240 90 238 90H212Q210 90 208 89Q206 87 206 85Q206 82 207 81Q208 80 209 80Q210 79 211 77Q212 76 212 73V26Q212 23 211 22Q210 20 209 20Q207 19 206 18Q206 17 206 15Q206 13 207 11Q209 10 211 9L224 4Q226 3 228 3Q231 2 233 2ZM306 51Q306 56 303 59Q300 62 295 62H271Q273 67 276 70Q280 74 286 74Q289 74 291 73Q294 72 296 70Q298 69 300 68Q302 67 303 67Q304 67 305 68Q306 69 306 70Q306 76 303 80Q301 84 297 86Q293 89 288 90Q283 92 278 92Q269 92 262 88Q255 84 251 77Q247 70 247 61Q247 51 251 44Q255 36 262 32Q269 28 279 28Q286 28 292 31Q299 33 302 39Q306 44 306 51ZM270 53Q270 53 270 54H276Q279 54 280 53Q280 52 280 50Q280 49 280 46Q280 44 279 42Q278 40 276 40Q274 40 273 42Q272 43 271 45Q271 48 271 50Q270 52 270 53ZM349 91H340Q336 91 334 89Q332 87 330 83L314 46Q314 45 313 44Q312 42 311 41Q309 40 308 39Q307 38 307 35Q307 33 309 31Q310 30 313 30H343Q348 30 348 35Q348 37 347 38Q346 40 345 40Q344 41 343 42Q342 43 342 44Q342 45 342 47Q343 49 343 50L352 73L361 50L360 46Q359 44 358 43Q357 42 356 40Q354 39 354 38Q353 37 353 35Q353 30 358 30H388Q390 30 391 32Q392 33 392 35Q392 37 391 39Q390 40 389 40Q388 41 387 42Q386 43 386 44Q386 45 386 47Q387 48 387 49L396 73L404 51Q404 50 405 49Q405 47 405 46Q405 44 404 43Q403 42 401 41Q400 40 399 39Q397 38 397 35Q397 33 399 32Q400 30 402 30H420Q423 30 424 31Q426 33 426 35Q426 37 425 38Q425 39 423 40Q420 43 419 45Q418 47 417 50L404 84Q401 91 393 91H385Q381 91 379 89Q376 87 375 83L368 65L359 84Q357 87 355 89Q353 91 349 91Z" /></svg><a href="/examples/salon">A made-up salon</a><span className="ib-count">3 new</span><button type="button" className="ib-pause" aria-label="Pause everything that moves"><svg viewBox="0 0 24 24" aria-hidden><path className="ib-stop" d="M7 5h4v14H7zM13 5h4v14h-4z" /><path className="ib-go" d="M8 5v14l11-7z" /></svg></button></div>
          <ul>{MAIL.map((m, i) => <li key={m.name} data-on={i ? undefined : ''} style={v({ '--i': i, '--x': m.at[0], '--y': m.at[1], '--r': m.at[2] })}><button type="button"><i className="ib-face" aria-hidden>{m.name[0]}</i><b>{m.name}</b>{' '}<span className={`ib-from is-${m.from}`}><Icon>{CHANNELS[m.from][1]}</Icon>{CHANNELS[m.from][0]}</span>{' '}<span className="ib-sent"><Check />Sent by you</span>{' '}<span className="ib-what">{m.says}</span></button></li>)}</ul>
          <div className="ib-note">
            <p className="ib-who"><Icon><path d="M4 7h12v9H4zM10 7V3.500M1.500 10v3M18.500 10v3M7.500 10.500v.2M12.500 10.500v.2M8 13.500h4" /></Icon><b>Assistant</b><span className="ib-state"><span>Writing</span><span>Ready for you</span><span>Sent</span></span></p>
            <div className="ib-text">{MAIL.map((m, i) => <p key={m.name} data-on={i ? undefined : ''} style={v({ '--up': `${[13, 9.5, 6][i]}em` })}>{m.answer.split(' ').map((w, k) => <span key={k} style={v({ '--w': k })}>{w} </span>)}</p>)}</div>
            <div className="ib-foot"><span className="ib-hint"><span>Learned from your answers</span><span>Your turn: press Send</span></span><button type="button" className="ib-send">Send<Icon><path d="M2.500 10 17.500 3l-4.500 14-3.500-5.500zM9.500 11.500 17.500 3" /></Icon><i className="ib-tap" aria-hidden /></button></div>
            <div className="ib-end"><p><svg viewBox="0 0 40 40" aria-hidden><circle cx="20" cy="20" r="18" /><path d="m12 20.500 5.500 5.500L28.500 15" /></svg><b>All answered.</b> Three places, one inbox. You just pressed Send.</p>
              <div><a className="cta" href={start}>Get this for your business<Arrow /></a><button type="button" className="ib-again" aria-label="Play it again"><Icon><path d="M4.500 10a5.500 5.500 0 1 0 1.800-4.100M6 2.700v3.500h3.500" /></Icon></button></div></div>
          </div>
        </div>
        <p className="sr" role="status" />
      </div>
    </div></section>
  );
}
export default memo(Inbox);

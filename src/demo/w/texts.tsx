import { useRef, useState } from 'react';
import { Browser, Btn, Chip, PHOTOS, Photo, Said, Seg, VERO, cx, useTimers } from '../bits';
import './texts.css';

export const photos = true;

/** A few answers, then Vero's About page, written word by word. Every text is written ahead: nothing is made up on the spot. */
type Who = 'weddings' | 'couples' | 'portraits';
type Love = 'calm' | 'real' | 'light';
type Where = 'sea' | 'mountains' | 'anywhere';
type Tone = 'warm' | 'simple' | 'bold';
const QS = [
  ['who', 'Who do you photograph?', [['weddings', 'Weddings'], ['couples', 'Couples'], ['portraits', 'Portraits']]],
  ['love', 'What do people love about working with you?', [['calm', 'It feels calm'], ['real', 'Real moments, not poses'], ['light', 'The light and colors']]],
  ['where', 'Where do you work?', [['sea', 'By the sea'], ['mountains', 'In the mountains'], ['anywhere', 'Wherever they are']]],
] as const;

const T: Record<Tone, { h: string; who: Record<Who, string>; love: Record<Love, string>; where: Record<Where, string>; end: string; btn: string }> = {
  warm: {
    h: "Hi, I'm Veronika",
    who: { weddings: 'I photograph weddings, and I love being there for the whole day, from the first nervous laugh to the last dance.', couples: 'I photograph couples, and I love the quiet minutes when two people forget I am there.', portraits: 'I photograph portraits, and I love helping people feel at ease in front of a camera.' },
    love: { calm: 'I keep things calm and easy, so you can enjoy every minute and simply be yourselves.', real: "I won't ask you to pose for hours. I watch for the real moments and keep them for you.", light: 'I follow the light, soft in the morning and golden in the evening, and I keep the colors true.' },
    where: { sea: 'Many of my favorite days happen by the sea, with wind in the veil and sand on the shoes.', mountains: 'Many of my favorite days happen in the mountains, where the view does half the work.', anywhere: 'I come to wherever your day happens, near or far.' },
    end: "Tell me about your plans. I'd love to hear them.", btn: 'Write to me',
  },
  simple: {
    h: 'About me',
    who: { weddings: "I'm Veronika. I photograph weddings.", couples: "I'm Veronika. I photograph couples.", portraits: "I'm Veronika. I photograph portraits." },
    love: { calm: 'I keep the day calm and easy.', real: 'I take real moments, not posed ones.', light: 'I work with natural light and true colors.' },
    where: { sea: 'I work mostly by the sea.', mountains: 'I work mostly in the mountains.', anywhere: 'I come to wherever you are.' },
    end: 'Write to me about your date.', btn: 'Contact',
  },
  bold: {
    h: "Photos you'll keep for life",
    who: { weddings: 'Weddings are my work, and every one gets my full attention.', couples: 'Couples are my favorite subject: two people, one story.', portraits: 'Portraits are my work: one person, seen clearly.' },
    love: { calm: 'No stress, no rush. Just a calm day, and photos that show it.', real: 'No stiff poses. Only the moments that really happened.', light: 'Light is everything. I chase it, and it shows.' },
    where: { sea: 'The sea is my studio.', mountains: 'The mountains are my studio.', anywhere: 'Your place becomes my studio, wherever it is.' },
    end: 'Dates fill up. Ask about yours today.', btn: 'Ask about your date',
  },
};

export default function Demo() {
  const [who, setWho] = useState<Who | ''>(''), [love, setLove] = useState<Love | ''>(''), [where, setWhere] = useState<Where | ''>(''), [tone, setTone] = useState<Tone>('warm');
  const [made, setMade] = useState<{ tone: Tone; who: Who; love: Love; where: Where } | null>(null), [shown, setShown] = useState(0), [live, setLive] = useState(false);
  const later = useTimers(), run = useRef(0);
  const val = { who, love, where }, setters = { who: setWho, love: setLove, where: setWhere } as Record<string, (v: string) => void>;
  const ready = who && love && where;

  const words = (m: NonNullable<typeof made>) => [T[m.tone].who[m.who], T[m.tone].love[m.love], T[m.tone].where[m.where], T[m.tone].end].join(' ').split(' ');
  const write = (m: NonNullable<typeof made>) => {
    const id = ++run.current, n = words(m).length;
    setMade(m); setLive(false);
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) { setShown(n); return; }
    setShown(0);
    const tick = (i: number) => { if (run.current !== id) return; setShown(i); if (i < n) later(() => tick(i + 1), 45); };
    later(() => tick(1), 250);
  };
  const go = () => { if (ready) write({ tone, who, love, where }); };
  const retone = (t: Tone) => { setTone(t); if (made) write({ ...made, tone: t }); };

  const all = made ? words(made) : [], done = made !== null && shown >= all.length;
  const sentences = made ? [T[made.tone].who[made.who], T[made.tone].love[made.love], T[made.tone].where[made.where], T[made.tone].end] : [];
  // The words so far, kept in their sentences: the first two make one paragraph, the rest the second.
  let left = shown;
  const parts = sentences.map((s) => { const w = s.split(' '), k = Math.max(0, Math.min(w.length, left)); left -= w.length; return w.slice(0, k).join(' '); });

  return (
    <div className="w-texts">
      <section className="w-texts-ask" aria-label="The questions">
        <p className="w-texts-brand">A few questions</p>
        {QS.map(([k, q, opts]) => (
          <div key={k} className="w-texts-q" role="group" aria-label={q}>
            <p>{q}</p>
            <div className="seg">{opts.map(([v, l]) => <Chip key={v} on={val[k] === v} onClick={() => setters[k](v)}>{l}</Chip>)}</div>
          </div>
        ))}
        <Btn disabled={!ready} onClick={go}>{made ? 'Write it again' : 'Write my page'}</Btn>
      </section>
      <div className="w-texts-out">
        <div className="w-texts-tone"><span>Tone</span><Seg label="Tone" options={[['warm', 'Warm'], ['simple', 'Simple'], ['bold', 'Bold']] as const} value={tone} set={retone} /></div>
        <Browser host={VERO.host} path="/about">
          <div className="w-texts-site">
            <p className="w-texts-logo">{VERO.name}</p>
            <div className="w-texts-page">
              <Photo p={PHOTOS.camera} sizes="(max-width: 700px) 90vw, 240px" />
              {made ? <div aria-live="off">
                <h3>{T[made.tone].h}</h3>
                <p>{parts[0]}{parts[1] ? ' ' + parts[1] : ''}{!parts[2] && !done ? <i className="w-texts-caret" aria-hidden /> : null}</p>
                {parts[2] ? <p>{parts[2]}{parts[3] ? ' ' + parts[3] : ''}{!done ? <i className="w-texts-caret" aria-hidden /> : null}</p> : null}
                <span className={cx('btn', 'w-texts-fake', !done && 'w-texts-wait')} aria-hidden>{T[made.tone].btn}</span>
              </div> : <div className="w-texts-empty"><h3>About</h3><p>Answer the questions, and your About page is written here.</p><i /><i /><i /></div>}
            </div>
          </div>
        </Browser>
        {done ? <div className="w-texts-check">
          {live ? <Said>The About page is live at {VERO.host}/about.</Said> : <><Said>Read it and check that every word is true. Nothing goes live before you say so.</Said><Btn onClick={() => setLive(true)}>It's all true, publish it</Btn></>}
        </div> : made ? <Said>Writing your About page…</Said> : null}
      </div>
    </div>
  );
}

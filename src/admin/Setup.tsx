import { useState } from 'react';
import { useData } from './store';
import { Block, Icon } from './ui';

const HIDE = 'gerz.setup', hidden = () => { try { return localStorage.getItem(HIDE) === 'off'; } catch { return false; } };
const hide = () => { try { localStorage.setItem(HIDE, 'off'); } catch { /* private mode: it comes back next time */ } };

/** The first days: what to do once, so that everything here works. Each line ticks itself off, and the list leaves when all are done. */
export default function Setup({ ready }: { ready: { agent: boolean } }) {
  const [gone, setGone] = useState(hidden), path = (p: string) => (gone ? null : `admin/${p}`);
  const know = useData<{ score: { sent: number } }>(path('knowledge')).data, money = useData<{ empty: boolean }>(path('money')).data, papers = useData<{ agreement: unknown; cards: string }>(path('agreement')).data, stats = useData<{ ads: { seen: string | null } }>(path('stats?days=7')).data;
  if (gone || !know || !money || !papers || !stats) return null;
  const list: [boolean, string, string, string, string][] = [
    [know.score.sent > 0, 'Answer somebody with the assistant', ready.agent ? 'Open a conversation, let it write, change what you like and send. It learns from your changes.' : 'It needs the OpenAI key first.', 'inbox', 'Inbox'],
    [!money.empty, 'Write down what you pay for', 'Hosting, web address, tools. Google Ads and the assistant count themselves.', 'money', 'Money'],
    [papers.cards === 'on', 'Let clients pay by card', 'Needs your Stripe account. Until then you tell each client how to pay.', 'money', 'Money'],
    [!!papers.agreement, 'Add your agreement', 'The text clients accept together with a proposal.', 'money', 'Money'],
    [!!stats.ads.seen, 'Connect Google Ads', 'Then you see here what one idea costs you.', 'visitors', 'Visitors'],
  ];
  const done = list.filter(([ok]) => ok).length;
  if (done === list.length) return null;
  return <Block title="To set up, once" className="setup" act={<button className="txt" onClick={() => { hide(); setGone(true); }}>Hide</button>}>
    <p className="soft">{done} of {list.length} done</p>
    <ul>{[...list].sort((a, b) => Number(a[0]) - Number(b[0])).map(([ok, title, why, to, where]) => <li key={title} className={ok ? 'ok' : ''}>{ok ? <p><i><Icon n="check" s={14} /></i><span><b>{title}</b><em className="hush">Done</em></span></p> : <a href={`#${to}`} aria-label={`${title} ${why} Open ${where}`}><i /><span><b>{title}</b><small>{why}</small></span><Icon n="right" s={18} /></a>}</li>)}</ul></Block>;
}

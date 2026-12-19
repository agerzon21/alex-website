import { Arrow } from '../site/Arrow';
import type { CSSProperties, ReactNode } from 'react';
import { screen } from '../site/pic';

/* The pieces the reading pages are made of. They become plain HTML, so nothing here may need JavaScript. Only the inbox on /booking moves (site/inbox.ts). */

export { Arrow };
/** The pages about prices and services lead to the form on the page for ads: it answers the same search, and ad visitors don't land on the home page with Well Inhaled. page.ts adds the campaign they came with. */
export const Go = ({ to = '/build#start', children = 'Tell us your idea' }: { to?: string; children?: ReactNode }) => <a className="cta" href={to}>{children}<Arrow /></a>;
export const Out = ({ to, children }: { to: string; children: ReactNode }) => <a href={to} rel="noopener">{children}</a>;

interface Shot { src: string; alt: string; /** On the first screen, so it loads right away. */ first?: boolean }
/** The screens in /play come in several sizes. */
const pic = (src: string, sizes: string) => src.startsWith('/play/') ? screen(src.slice(6, -5), sizes) : { src };
const load = (first?: boolean) => first ? { fetchPriority: 'high' as const } : { loading: 'lazy' as const };
/** A phone. Pictures whose name starts with a- or va- come from an iPhone and leave room for its camera, b- from an Android phone. */
export function Phone({ src, alt, first }: Shot) {
  const name = src.split('/').pop()!, kind = /^(a|va)-/.test(name) ? 'ios' : /^b-/.test(name) ? 'droid' : 'plain';
  return <div className={`ph ${kind}`}><img {...pic(src, '(max-width: 900px) 201px, 350px')} alt={alt} width={700} height={kind === 'droid' ? 1557 : kind === 'ios' ? 1521 : /well-inhaled/.test(name) ? 1515 : 1522} {...load(first)} /></div>;
}
/** A browser window. */
export const Window = ({ src, alt, host, first }: Shot & { host: string }) => <div className="win"><p aria-hidden><i /><i /><i /><span>{host}</span></p><img {...pic(src, '(max-width: 900px) 118vw, 1240px')} alt={alt} width={1600} height={1000} {...load(first)} /></div>;

/** A band in the project's color with its screens on it. `k` is how they stand together. */
export const Show = ({ k, children, note }: { k: 'duo' | 'trio' | 'win' | 'wins' | 'mix'; children: ReactNode; note?: ReactNode }) => <figure className={`show ${k}`}><div {...(k === 'trio' && { tabIndex: 0, role: 'group', 'aria-label': 'Three screens. On a phone, swipe sideways' })}>{children}</div>{note && <figcaption>{note}</figcaption>}</figure>;
/** A heading on the left that stays while its text passes by on the right. */
export const Part = ({ h, id, children }: { h: string; id?: string; children: ReactNode }) => <section className="part" id={id}><h2>{h}</h2><div>{children}</div></section>;
export const Facts = ({ list }: { list: [value: string, label: string][] }) => <dl className="facts">{list.map(([v, l]) => <div key={l}><dt>{l}</dt><dd>{v}</dd></div>)}</dl>;
/** Short points: a few words in bold, then the rest of the sentence. */
export const Points = ({ list }: { list: [string, ReactNode][] }) => <ul className="points">{list.map(([b, t]) => <li key={b}><b>{b}</b> {t}</li>)}</ul>;
export const Table = ({ head, rows, note }: { head: string[]; rows: ReactNode[][]; note?: ReactNode }) => (
  <div className="tab"><table><thead><tr>{head.map((h, i) => <th key={i} scope="col">{h || <span className="sr">What</span>}</th>)}</tr></thead><tbody>{rows.map((r, i) => <tr key={i}>{r.map((c, j) => j ? <td key={j} data-h={head[j]}>{c}</td> : <th key={j} scope="row">{c}</th>)}</tr>)}</tbody></table>{note && <p className="fine">{note}</p>}</div>
);
export const Ask = ({ q, children }: { q: string; children: ReactNode }) => <div className="ask"><h3>{q}</h3>{children}</div>;
/** One price, with what it stands for. */
export const Price = ({ from, name, children }: { from: string; name: string; children: ReactNode }) => <aside className="price" role="none"><p className="cost"><small>from</small>{from}</p><div><h3>{name}</h3>{children}</div></aside>;
export const color = (c: string) => ({ '--c': c }) as CSSProperties;

import type { Project } from './projects';

type Parts = NonNullable<Project['parts']>;
const List = ({ parts }: { parts: Parts }) => <dl>{parts.map(([name, text]) => <div key={text}>{name && <dt>{name}</dt>}<dd>{text}</dd></div>)}</dl>;

/** The Story tab: one strong opening, then everything there is at a glance, in each project's own material (story.css). What each part does in detail is the next tab's job. */
export default function Story({ project: { about, parts = [], end, go, url } }: { project: Project }) {
  const groups = parts.reduce<[string, Parts][]>((all, part) => { if (part[2]) all.push([part[2], []]); all[all.length - 1]?.[1].push(part); return all; }, []);
  return (
    <div className="story">
      {about.split('\n').map((t) => <p key={t}>{t}</p>)}
      {groups.length ? <ul className="parts">{groups.map(([title, of]) => { const [n, word] = title.split(' '); return <li key={title}><p><b>{n}</b> {word}</p><List parts={of} /></li>; })}</ul> : parts.length > 0 && <div className="parts"><List parts={parts} /></div>}
      {end && <p className="end">{end}{go && <> <a href={url} target="_blank" rel="noopener">{go}</a></>}</p>}
    </div>
  );
}

import type { Feature } from './pricing';

/** A line of a price list. A part that is never in the price ends with a small "extra", held together with the last word, so it never stands alone on a line. */
export default function Line({ x }: { x: Pick<Feature, 'text' | 'extra'> }) {
  const at = x.text.lastIndexOf(' ') + 1;
  return x.extra ? <>{x.text.slice(0, at)}<span className="with-extra">{x.text.slice(at)}<span className="is-extra"><span aria-hidden>extra</span><span className="sr">, costs extra</span></span></span></> : <>{x.text}</>;
}

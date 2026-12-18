import type { ProjectId } from './projects';

/** Two pictures from the article, which look out of the card. */
const PICS: Partial<Record<ProjectId, [string, string]>> = {
  spysocial: ['/play/b-fake-480.webp', '/play/a-vote-480.webp'],
  vero: ['/play/vcam-p-960.webp', '/play/va-portal-480.webp'],
  wellinhaled: ['/shots/well-inhaled-ingredients.webp', '/shots/well-inhaled-home-phone.webp'],
  whathelped: ['/shots/what-helped-before-and-after.webp', '/shots/what-helped-today.webp'],
};

/** The way from an opened project to its article. */
export default function Read({ id, to }: { id: ProjectId; to: string }) {
  return (
    <a className="read" href={to}>
      <span className="read-say"><small>The whole story</small><b>How it was built</b></span>
      <span className="read-pics" aria-hidden>{PICS[id]?.map((src) => <img key={src} src={src} alt="" decoding="async" />)}</span>
      <svg viewBox="0 0 24 24" aria-hidden><path d="m9 6 6 6-6 6" /></svg>
    </a>
  );
}

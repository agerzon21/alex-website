import { GOOGLE_REVIEW, TRUSTPILOT_REVIEW } from '../shared/contact';

/** The signs of both, drawn here, so nothing loads from their servers. */
const STAR = <svg viewBox="0 0 24 24" aria-hidden><path fill="#00b67a" d="M24 9.286h-9.179L12 .643 9.179 9.286H0l7.429 5.357-2.821 8.643 7.429-5.357 4.571-3.286z" /><path fill="#005128" d="m12 17.964 5.214-1.321 2.179 6.714z" /></svg>;
const G = <svg viewBox="0 0 48 48" aria-hidden><path fill="#ea4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" /><path fill="#4285f4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" /><path fill="#fbbc05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78z" /><path fill="#34a853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" /></svg>;

/**
 * Where people can leave a review, two quiet lines at the foot of every page. Each shows only once its address is set in contact.ts.
 * STARS: no stars and no count yet. Once there are reviews, the stars and how many go at the start of this line, written on the page, never loaded from Trustpilot or Google.
 */
export default function Reviews() {
  if (!TRUSTPILOT_REVIEW && !GOOGLE_REVIEW) return null;
  return <p className="reviews">
    {TRUSTPILOT_REVIEW && <a href={TRUSTPILOT_REVIEW} target="_blank" rel="noopener">{STAR}Leave us a review on Trustpilot</a>}
    {GOOGLE_REVIEW && <a href={GOOGLE_REVIEW} target="_blank" rel="noopener">{G}Review us on Google</a>}
  </p>;
}

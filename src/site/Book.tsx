import { Free } from './Free';

/**
 * The words on the main buttons, as the films end with them: everywhere on the pages for ads, in the header and at the end on all others. A narrow header shows only "free consultation" (base.css).
 * In one piece: a button lays its parts out side by side, and would lose the spaces between loose words.
 */
export const BOOK = 'Book your free consultation';
export default function Book() { return <span><span className="your">Book your </span><Free /> consultation</span>; }

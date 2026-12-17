import { Free } from './Free';

/**
 * The words on the main buttons of the pages for ads, as the films end with them.
 * In one piece: a button lays its parts out side by side, and would lose the spaces between loose words.
 */
export const BOOK = 'Book your free consultation';
export default function Book() { return <span>Book your <Free /> consultation</span>; }

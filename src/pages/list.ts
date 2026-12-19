import type { Page } from './types';
import { APPS, BOOKING, GONE, LEAVE, NOT_FOUND, PHOTOGRAPHERS, PRICES, SEO, YOURS } from './offers';
import { REVIEW } from './review';
import { CALL } from './call';
import { HELPED, INHALED, SPYSOCIAL } from './work';
import { REVIEWS } from './reviews';

export type { Page };
export { NOT_FOUND };
/** Every page for reading. No two of them answer the same search; docs/redesign/SEO.md says which one answers what. /reviews only once a review is approved (reviews.tsx). */
export const PAGES: Page[] = [PHOTOGRAPHERS, YOURS, PRICES, BOOKING, LEAVE, GONE, REVIEW, CALL, APPS, SEO, SPYSOCIAL, HELPED, INHALED, ...(REVIEWS ? [REVIEWS] : [])];

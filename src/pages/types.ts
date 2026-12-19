import type { ReactNode } from 'react';

/** One page for reading. Its address also has to be in vercel.json ("rewrites"). */
export interface Page {
  path: string;
  /** In links and in the small line above the heading. */
  name: string;
  /** For the browser tab and the search result: at most about 60 characters. */
  title: string;
  /** Under the title in the search result: at most about 155 characters. */
  description: string;
  published: string;
  /** The last real change of the words or pictures. It is shown on the page and goes into the sitemap, so never move it without a reason. */
  changed: string;
  kind: 'work' | 'offer' | 'none';
  /** The page's color, and what can be read on it. */
  color: string; on?: string;
  /** For the admin's visitor numbers. */
  project?: string;
  /** What the page is about, for machines: name and address. */
  about?: [string, string];
  /** The line under the picture when somebody sends the link in a message. Messages cut it after about 110 characters. */
  tap: string;
  /** That picture, 1200 x 630. scripts/share.mjs makes it. */
  image: string; imageAlt: string;
  /** Extra lines for the head, such as a picture that should load first. */
  preload?: string;
  h1: string; lead: ReactNode; actions?: ReactNode;
  side?: ReactNode; sideKind?: 'inbox' | 'phones' | 'win' | 'prices' | 'list' | 'fix';
  /** A form of its own, below the first words on the left, before the picture on a phone. `form` is its place: the buttons at the top and at the end lead there. */
  ask?: ReactNode; form?: string;
  /** Styles only this page needs (a file imported with ?inline). */
  css?: string;
  body: ReactNode;
  end?: string; /** The sentence beside it, and the words on its button, which leads to `form` when there is one. */ endLine?: string; endAct?: ReactNode; /** The sentence beside it, naming the visitor's state at `{in}` (site/where.ts). */ endWhere?: string;
  /** The first words in the form, for people who come from this page (page.ts). They can change them. */
  start?: string;
  /** Two or three pages to read next, and the few words about this one when another page leads here. */
  next: string[]; teaser: string;
}

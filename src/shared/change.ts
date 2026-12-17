/* What a change that somebody asks for looks like, whether the client writes it on their page or Alex makes it out of an email or a call. */

/** A picture sent with a change is saved in the project's files; the request names it on its last line. */
const PIC = '\n\nPictures: ';
export const withPictures = (body: string, names: string[]) => (names.length ? `${body}${PIC}${names.join(' | ')}` : body);
export const splitPictures = (body: string): [string, string[]] => { const i = body.lastIndexOf(PIC.trimStart()); return i < 0 ? [body, []] : [body.slice(0, i).trimEnd(), body.slice(i + PIC.trimStart().length).split(' | ').map((s) => s.trim()).filter(Boolean)]; };
/** The first sentence without "Hi Alex, please", short enough for a list. */
export const titleOf = (body: string) => {
  const all = body.trim(), bare = all.replace(/^(hi|hello|hey|dear|good (morning|afternoon|evening))( there| alex)?\s*([,.!:]|\n)\s*/i, '').replace(/^please,?\s+/i, '') || all;
  const line = bare.split('\n')[0], s = (line.match(/^.*?[.!?](?=\s|$)/)?.[0] ?? line).trim(), t = s.charAt(0).toUpperCase() + s.slice(1);
  return t.length <= 80 ? t.replace(/([^.])\.$/, '$1') : `${t.slice(0, 77).replace(/\s+\S*$/, '')}...`;
};

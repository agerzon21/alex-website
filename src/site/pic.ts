/**
 * How wide each kind of picture in /play is. A project's letter and one more name the kind: `vw-` a browser window (1600 by 1000),
 * `nf-` the still of a recording in a window (1280 by 800), anything else a phone (700 by 1521).
 */
const wide = (file: string) => /^w-site/.test(file) ? 1200 : /^w-safety/.test(file) ? 1440 : /^[a-z]w-/.test(file) ? 1600 : /^(sign|vcam|[a-z]f)-/.test(file) ? 1280 : /^(card|caught|draw)-/.test(file) ? 640 : 700;
/** Its smaller copies, for phones and cards: `<file>-<width>` lies next to the big one. */
const copies = (file: string, big: number) => /^[a-z]w-/.test(file) ? [960, 1120] : /^card-/.test(file) ? [480, 560] : [big > 1000 ? 960 : 480];
/** How wide a picture is shown on the devices. On small screens they have their own width. */
export const onDevice = (small: string, big: number) => `(max-width: 900px) ${small}, (max-height: 500px) ${small}, ${big}px`;
/** A screen from /play in all its sizes. `sizes` says how wide it is shown; without it, on the devices. */
export const screen = (file: string, sizes?: string) => {
  const big = wide(file), all = [...copies(file, big).map((w) => `/play/${file}-${w}.webp ${w}w`), `/play/${file}.webp ${big}w`];
  return { src: `/play/${file}.webp`, srcSet: all.join(', '), sizes: sizes ?? onDevice(big > 1000 ? 'min(92vw, 604px)' : /^card-/.test(file) ? '186px' : '201px', big) };
};

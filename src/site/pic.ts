/** How wide each kind of picture in /play is. */
const wide = (file: string) => /^w-site/.test(file) ? 1200 : /^w-safety/.test(file) ? 1440 : /^vw-/.test(file) ? 1600 : /^(sign|vcam)-/.test(file) ? 1280 : /^(card|caught|draw)-/.test(file) ? 640 : 700;
/** A screen from /play, at two sizes: `<file>-480` (phones and cards) or `<file>-960` (browser windows) lies next to the big one, for small screens. `sizes` says how wide it is shown; without it, on the devices. */
export const screen = (file: string, sizes?: string) => {
  const big = wide(file), small = big > 1000 ? 960 : 480, box = big > 1000 ? 'min(92vw, 604px)' : '201px';
  return { src: `/play/${file}.webp`, srcSet: `/play/${file}-${small}.webp ${small}w, /play/${file}.webp ${big}w`, sizes: sizes ?? `(max-width: 900px) ${box}, (max-height: 500px) ${box}, ${big}px` };
};

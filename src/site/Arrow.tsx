const WAY = { right: 'M4 12h15M13 6l6 6-6 6', down: 'M12 4v15M6 13l6 6 6-6', send: 'M20.500 3.500 10.500 13.500M20.500 3.500 14 20.500l-3.500-7-7-3.500z' };
/** The dark tile at the end of a yellow button, on the seven colors, like the word "free". Now and then a light runs over the button and takes the arrow along (gold.css). */
export const Tile = ({ d, to = 'right' }: { d: string; /** Where the sign leaves to, and comes back from. */ to?: 'right' | 'down' | 'send' | 'still' }) => <i className={`tip is-${to}`} aria-hidden><svg viewBox="-8.7 -8.7 41.4 41.4"><path d={d} /></svg></i>;
export const Arrow = ({ to = 'right' }: { to?: keyof typeof WAY }) => <Tile d={WAY[to]} to={to} />;

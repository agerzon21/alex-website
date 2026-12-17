/** The word people should not miss, where they can act: the consultation and the estimate cost nothing (Alex, December 17, 2026). In running text it stays a word like any other. */
export const Free = ({ children = 'free' }: { children?: string }) => <strong className="free">{children}</strong>;
/** The same for a text from a list. */
export const Stressed = ({ text }: { text: string }) => { const [before, word, after] = text.split(/\b(free)\b/i); return word ? <>{before}<Free>{word}</Free>{after}</> : <>{text}</>; };

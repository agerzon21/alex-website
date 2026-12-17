/** The language somebody wrote in, for the ready texts, which exist only in English. Only what is certain counts: null means that nothing is said about it. */
export type Tongue = 'English' | 'Spanish' | 'Russian' | 'Ukrainian' | 'Portuguese';
const WORDS: [Tongue, RegExp][] = [
  ['Spanish', /^(el|la|los|las|un|una|y|que|qué|para|por|con|mi|mis|me|es|soy|tengo|necesito|quiero|quisiera|busco|hola|buenos|buenas|gracias|negocio|página|sitio|cuánto|cuanto|cuesta|está|más|del|al|en|de|su|sí|pero|puedo|mañana|lunes|martes|miércoles|jueves|viernes|sábado|domingo|tarde)$/],
  ['Portuguese', /^(o|os|um|uma|e|que|para|com|meu|minha|não|você|olá|obrigado|obrigada|preciso|quero|negócio|quanto|custa|está|mais|do|da|em|de|são|eu|tenho|por|site)$/],
  ['English', /^(the|a|an|and|i|my|you|for|to|is|are|with|of|it|that|this|we|have|need|want|would|like|can|hi|hello|thanks|thank|your|on|in|at|how|much|website|business|works|yes)$/],
];
export function tongue(text: string): Tongue | null {
  // The form adds these lines to the idea, in English. The beginning is enough: a very long email without a space would keep the page busy for seconds.
  const said = text.slice(0, 4000).replace(/^(Kind|Package|When): .*$/gm, '').replace(/\S*(@|:\/\/)\S*/g, ' ').toLowerCase(), letters = said.match(/\p{L}/gu)?.length ?? 0, cyrillic = said.match(/\p{Script=Cyrillic}/gu)?.length ?? 0;
  if (cyrillic >= 3 && cyrillic > letters / 2) return /[іїєґ]/.test(said) ? 'Ukrainian' : 'Russian';
  const words = said.match(/\p{L}+/gu) ?? [], n = WORDS.map(([t, re]) => [t, words.filter((w) => re.test(w)).length + (t === 'Spanish' && /[¿¡ñ]/.test(said) ? 2 : t === 'Portuguese' && /[ãõç]/.test(said) ? 2 : 0)] as const).sort((a, b) => b[1] - a[1]);
  return n[0][1] >= 2 && n[0][1] > n[1][1] ? n[0][0] : null;
}
/** Their language, from the newest message that shows it, unless it is English. */
export function foreign(mails: { direction: string; body?: string | null }[]): Tongue | null {
  for (const m of [...mails].reverse()) if (m.direction === 'in') { const t = tongue(m.body ?? ''); if (t) return t === 'English' ? null : t; }
  return null;
}

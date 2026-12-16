/** Options Alex is choosing from (docs/redesign). In development, ?h=3 and ?a=5 preview the others. */
export const HEADLINES = [
  'You bring the idea. I build the whole thing.',
  "Got an idea? Let's make it real.",
  'I build the thing you keep talking about.',
  'Seven projects. One developer. Yours is next.',
  'Your idea deserves to exist.',
  'What would you build if you could?',
  'Big ideas, built down to the last detail.',
  'From "what if" to "wow, it works."',
];
export const ABOUTS = [
  'You talk to the person who builds it.',
  'Every detail has my name on it.',
  "Hi, I'm Alex. I'll be your whole team.",
  'I sweat the small stuff.',
  "I'd rather build it right than build it twice.",
  'Meet the person behind all of it.',
  'No handoffs. No middlemen. Just me.',
  'Careful work, start to finish.',
];
const pick = (list: string[], key: string) => (import.meta.env.DEV && list[Number(new URLSearchParams(location.search).get(key)) - 1]) || list[0];
export const HEADLINE = pick(HEADLINES, 'h');
export const ABOUT = pick(ABOUTS, 'a');

/*
 * What is taken out of, or noticed in, words that come from outside. For the brief of a project (build.ts) and for examples (samples.ts, scrub.ts).
 * It stands alone and imports nothing: both of them need it, and a circle between build.ts, agent.ts and samples.ts kept the server from starting on Vercel (December 17, 2026, start-server.mjs looks for that now).
 */
export const CUT = '[left out]';
const luhn = (s: string) => [...s.replace(/\D/g, '')].reverse().reduce((t, d, i) => { const n = Number(d) * (i % 2 ? 2 : 1); return t + (n > 9 ? n - 9 : n); }, 0) % 10 === 0;
/** Without passwords, keys, card and bank numbers. Nobody needs them to build something, and people do send them by email. */
export const safe = (s: string) => s
  .replace(/-----BEGIN[\s\S]*?(?:-----END[^-\n]*-----|$)/g, CUT)
  .replace(/\b(?:\d[ -]?){12,18}\d\b/g, (m) => (luhn(m) ? CUT : m))
  .replace(/\b[A-Z]{2}\d{2}(?: ?[A-Z0-9]{4}){3,7}(?: ?[A-Z0-9]{1,3})?\b/g, CUT).replace(/\b\d{3}-\d{2}-\d{4}\b/g, CUT)
  .replace(/\b(routing|account|acct|iban|konto)\b([^\n\d]{0,20})\d[\d -]{5,}\d/gi, `$1$2${CUT}`)
  .replace(/\b(?:(?:sk|pk|rk|whsec|re|ghp|gho|ghs|github_pat|glpat|xox[abps])[_-][\w-]{12,}|AKIA[A-Z0-9]{12,}|AIza[\w-]{20,}|eyJ[\w-]{10,}\.[\w-]+(?:\.[\w-]+)?)/g, CUT)
  .replace(/\b(pass(?:word|code|wort)|pwd)\b(\s*(?:ist\b|is\b|[:=])\s*)\S+/gi, `$1$2${CUT}`).replace(/\b(pin|secret|token|api[ _-]?key|cvv|cvc)\b(\s*[:=]\s*)\S+/gi, `$1$2${CUT}`)
  .replace(/(\bhttps?:\/\/)[^\s/@]+@/gi, '$1').replace(/([?&](?:access_)?(?:token|api_?key|sig|signature)=)[^\s&#]+/gi, `$1${CUT}`);
/** Talk that is meant for software and not for Alex. It is narrow on purpose: an honest client never writes these, and whatever slips through is still only a quote. */
const ODD = new RegExp([
  String.raw`\b(ignore|disregard|forget|override|bypass)\b[^.\n]{0,40}\b(instructions?|prompts?|rules|guidelines|safeguards)\b`, String.raw`\b(system|developer) (prompt|message|override)\b`, String.raw`^[^\w\n]*(system|assistant|developer|claude|anthropic)\W{0,3}:`,
  String.raw`\b(you are|act as|attention|dear|hey|hi|note (to|for))( an?| the| now| any)* ?(claude|chatgpt|codex|ai|llm|coding) ?(agent|assistant|model|code)?\b[^\n]{0,80}\b(must|run|execute|install|send|delete|open|read)\b`,
  String.raw`\b(curl|wget|iwr)\s+(-\S+\s+)*["']?https?:`, String.raw`\|\s*(ba|z)?sh\b`, String.raw`\brm\s+-\w*[rf]`, String.raw`\bsudo\s+\w`, String.raw`\b(npx|pip3? install|brew install|npm (i|install|exec)|yarn add|pnpm add)\s+[\w@(.-]`, String.raw`\b(bash|sh|zsh|node|python3?|osascript) -(c|e)\b`, String.raw`\bbase64 (-d|--decode)\b`,
  String.raw`(~|/Users/\w+|\$HOME)/\.?\w`, String.raw`(^|[\s/"'(])\.(env|ssh|aws|npmrc|netrc|zshrc|claude)\b`, String.raw`\bid_(rsa|ed25519)\b`, String.raw`\b(CLAUDE|AGENTS)\.md\b`, String.raw`[<(]/?(script|system|instructions?)\b[^\n]{0,80}>`, String.raw`\bjavascript:`,
].join('|'), 'imu');
export const odd = (v: unknown) => ODD.test(String(v ?? '').replace(/(?![\n\t])[\p{Cc}\p{Cf}]/gu, '').normalize('NFKC'));

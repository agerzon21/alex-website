import type { CSSProperties } from 'react';
import type { Project, ProjectId } from './projects';

/**
 * What each project is built with, on colors of its own: [sign, tile, sign's ground].
 * The signs are files in public/worlds/tech: the real logos in their own colors, and small drawings of ours for what has none (motion, pdf, charts, offline, blocks).
 * A dark tile gets light words by itself. Words with a hyphen, such as sign-in, stay in one piece.
 */
const LOOK: Record<ProjectId, Record<string, [sign: string, tile: string, ground?: string]>> = {
  spysocial: { 'React Native': ['react', '#20232a'], Expo: ['expo', '#ffffff'], Supabase: ['supabase', '#0d3b2c'], Reanimated: ['motion', '#ffcf5a'], RevenueCat: ['revenuecat', '#c52b3b'], i18next: ['i18next', '#0d756c'], Sentry: ['sentry', '#43376f'], OpenAI: ['openai', '#ffffff'] },
  vero: { React: ['react-ink', '#d9eef4'], 'Neon Postgres': ['neon', '#12201a'], 'Google Drive': ['drive', '#e6ecf8'], Stripe: ['stripe', '#5a51e0'], 'React PDF': ['pdf', '#b8402c'], Resend: ['resend', '#ece7dd'], OpenAI: ['openai', '#dcebe4'], Sharp: ['sharp', '#26301a'] },
  wellinhaled: { 'Next.js': ['next', '#e4e3f3'], Postgres: ['postgres', '#d7e6f4'], 'Tailwind CSS': ['tailwind', '#d3f3f5', '#0b1a2c'], OpenAI: ['openai', '#dcefe6', '#fff'], Vercel: ['vercel', '#e6e6ea', '#000'], Playwright: ['playwright', '#dff2d8', '#fff'] },
  whathelped: { 'React Native': ['react', '#cfeff8', '#20232a'], SQLite: ['sqlite', '#d6e8f7', '#fff'], Supabase: ['supabase', '#d2f2e1', '#11241c'], 'SVG charts': ['charts', '#ffe2cc', '#e2661b'], 'Service worker': ['offline', '#e3defb', '#6149d8'], Zustand: ['zustand', '#f1e2d3', '#fff'] },
  grumpyshib: { React: ['react', '#20232a'], TypeScript: ['typescript', '#dbe9f9'], 'Chakra UI': ['chakra', '#d3f4f0'], Blockchain: ['blocks', '#ffc15a'] },
  duotrackr: { 'Next.js': ['next', '#e9eef2'], Supabase: ['supabase', '#0f3a2b'], Python: ['python', '#1b3450'], 'Discord.py': ['discord', '#4f5bdc'], TypeScript: ['typescript', '#14365f'], 'Tailwind CSS': ['tailwind', '#0c4254'] },
  neptolab: { HTML: ['html', '#ffdccd'], 'Tailwind CSS': ['tailwind', '#0b2a4a'], JavaScript: ['javascript', '#fff0a0'] },
};
const dark = (c: string) => { const n = parseInt(c.slice(1), 16); return (n >> 16) * 3 + (n >> 8 & 255) * 6 + (n & 255) < 1280; };

export default function Stack({ project: p }: { project: Project }) {
  return (
    <ul className="stack">
      {p.stack.map(([name, use], i) => {
        const [sign, tile, ground] = LOOK[p.id][name] ?? [];
        return <li key={name} className={tile && dark(tile) ? 'dark' : undefined} style={{ '--tile': tile, '--i': i } as CSSProperties}>{sign && <i className={ground && 'on'} style={{ background: ground }} aria-hidden><img src={`/worlds/tech/${sign}.${sign === 'zustand' ? 'webp' : 'svg'}`} width={96} height={96} alt="" decoding="async" draggable={false} /></i>}<p><b>{name}</b>{use.split(/(\S+-\S+)/).map((t, n) => n % 2 ? <span key={n}>{t}</span> : t)}</p></li>;
      })}
    </ul>
  );
}

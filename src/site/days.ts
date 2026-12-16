/** Made-up data for the What Helped chart: three reasons people keep a log, 91 days each. Day 1 is September 15, 2026. */
export interface Case {
  tab: string;
  item: string; unit: string; color: string;
  /** [first day, amount a day]; holds until the next one. */
  steps: [number, number][];
  feels: { name: string; color: string; days: number[]; line: number[] }[];
  end: string;
}
export const LAST = 90;
const DAY = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
export const dayName = (i: number) => DAY.format(new Date(2026, 8, 15 + i));

const noise = (i: number, k: number) => { const s = Math.sin(i * 12.9898 + k * 78.233) * 43758.5453; return s - Math.floor(s) - 0.5; };
/** A rating from 0 to 10 for every day, and the same days averaged over the week around each, which is the line people can read. */
const feel = (name: string, color: string, k: number, at: (d: number) => number) => {
  const days = Array.from({ length: LAST + 1 }, (_, d) => Math.max(0, Math.min(10, Math.round(at(d) + noise(d, k) * 2.6))));
  const soft = (v: number[], r: number) => v.map((_, d) => { let n = 0, sum = 0; for (let j = Math.max(0, d - r); j <= Math.min(LAST, d + r); j++) { const w = r + 1 - Math.abs(j - d); n += w; sum += w * v[j]; } return sum / n; });
  return { name, color, days, line: soft(soft(days, 4), 2) };
};
/** A bump that starts on `day`, peaks a few days later and fades over about two weeks. */
const bump = (d: number, day: number, size: number) => d < day ? 0 : size * ((d - day) / 5) * Math.exp(1 - (d - day) / 5);
const ORANGE = '#d05a1e', BLUE = '#1f6fd0';

// The results are mixed on purpose: the app shows what changed and never claims that something worked.
export const CASES: Case[] = [
  {
    tab: 'Lowering a dose', item: 'Medication A', unit: 'mg', color: '#0a7784', steps: [[0, 40], [24, 30], [46, 20], [68, 10]],
    feels: [feel('Headache', ORANGE, 1, (d) => 3 + bump(d, 24, 3.2) + bump(d, 46, 3.6) + bump(d, 68, 2.6)), feel('Energy', BLUE, 2, (d) => 4.6 + d * 0.028 - bump(d, 24, 1.2) - bump(d, 46, 1.4) - bump(d, 68, 1))],
    end: 'It shows what changed. You decide what helped.',
  },
  {
    tab: 'Quitting', item: 'Cigarettes', unit: '', color: '#0a7784', steps: [[0, 14], [18, 10], [34, 6], [48, 3], [60, 0]],
    feels: [feel('Cravings', ORANGE, 3, (d) => 4.4 + bump(d, 18, 1.8) + bump(d, 34, 1.6) + bump(d, 60, 3.6) - Math.max(0, d - 66) * 0.12), feel('Sleep', BLUE, 4, (d) => 5.6 - bump(d, 34, 1.2) - bump(d, 60, 2.6) + Math.max(0, d - 70) * 0.05)],
    end: 'Every day counts, also the hard ones.',
  },
  {
    tab: 'Trying a supplement', item: 'Magnesium', unit: 'mg', color: '#0a7784', steps: [[0, 0], [28, 200], [58, 300]],
    feels: [feel('Sleep', BLUE, 5, (d) => 4.6 + Math.min(1.5, Math.max(0, d - 30) * 0.06)), feel('Headache', ORANGE, 6, (d) => 3.7 + 0.5 * Math.sin(d / 9))],
    end: 'Some things change. Some don\'t. Now you know.',
  },
];
export const dose = (c: Case, d: number) => c.steps.filter(([from]) => from <= d).pop()![1];
export const mean = (v: number[], from: number, to: number) => { const s = v.slice(Math.max(0, from), Math.min(LAST + 1, to)); return s.length < 4 ? null : s.reduce((a, b) => a + b, 0) / s.length; };

import type { ProjectId } from './projects';

/**
 * The layout of one real phone screen per project, 402 x 820. The sketch and the design are both drawn from it,
 * so they line up with the screenshot.
 *   b: box [x, y, w, h, fill, radius, stroke]   i: picture [x, y, w, h, fill, radius]   o: dot [cx, cy, r, fill]
 *   t: words [x, baseline, size, color, text, weight]   l: small print [x, y, width, lines, line height, color]
 */
export type Item =
  | ['b', number, number, number, number, string, number?, string?]
  | ['i', number, number, number, number, string, number?]
  | ['o', number, number, number, string]
  | ['t', number, number, number, string, string, number?]
  | ['l', number, number, number, number, number, string];
export interface Screen { top: string; light?: boolean; bg: string; font: string; what: string; items: Item[] }

const row = (y: number, c: string, name: string): Item[] => [['b', 18, y, 367, 116, '#ecd9a8', 11, '#0a0a0a'], ['b', 20, y + 2, 73, 112, c, 8], ['o', 56, y + 56, 27, '#fefaea'], ['b', 104, y + 40, 128, 25, c, 3, '#0a0a0a'], ['t', 111, y + 58, 14, '#0a0a0a', name, 800]];
const nav = (y: number, c: string, on: string, at: number): Item[] => [['b', 0, y, 402, 62, '#ffffff', 0, '#dfe5e8'], ...[50, 150, 251, 351].flatMap((x, i): Item[] => [['o', x, y + 20, 9, i === at ? on : c], ['l', x - 20, y + 42, 40, 1, 10, i === at ? on : c]])];
const dose = (y: number, name: string, item: string, dot: string): Item[] => [['b', 16, y, 369, 210, '#ffffff', 18], ['t', 33, y + 33, 20, '#0c2b30', name, 700], ['l', 33, y + 48, 130, 1, 12, '#6f8a8f'], ['o', 39, y + 83, 5, dot], ['t', 51, y + 89, 16, '#0c2b30', item, 700], ['l', 51, y + 103, 160, 1, 12, '#6f8a8f'], ['b', 29, y + 156, 168, 45, '#0a7784', 11], ['t', 82, y + 184, 16, '#ffffff', 'Log dose', 700], ['b', 205, y + 156, 168, 45, '#b5e4e6', 11], ['t', 256, y + 184, 16, '#0c5a64', 'How I feel', 700]];
const ingredient = (y: number, c: string, w: number): Item[] => [['o', 55, y + 25, 14, c], ['l', 84, y + 21, w, 1, 12, '#222'], ['l', 290, y + 21, 56, 1, 12, '#777'], ['b', 33, y + 50, 337, 1, '#e5e5e5']];
const pill = (x: number, y: number, w: number): Item[] => [['b', x, y, w, 34, '#ffffff', 17, '#d7dde6'], ['o', x + 20, y + 17, 6, '#16a3c7'], ['l', x + 36, y + 14, w - 52, 1, 10, '#475569']];

export const SCREENS: Record<ProjectId, Screen> = {
  spysocial: { top: '#1e1e1e', light: true, bg: '#4467a4', font: "'Potta One',cursive", what: 'the vote in SpySocial', items: [
    ['b', 0, 0, 402, 54, '#1e1e1e'], ['o', 41, 22, 22, '#c22233'], ['t', 173, 29, 21, '#fefaea', 'Vote', 400], ['b', 299, 3, 39, 30, '#ffcf5a', 6], ['b', 354, 3, 25, 36, '#fefaea', 3],
    ['b', 18, 71, 367, 132, '#fefaea', 11, '#0a0a0a'], ['b', 35, 88, 150, 28, '#fefaea', 4, '#d7263d'], ['t', 47, 108, 15, '#d7263d', 'VOTE CALLED', 800], ['b', 258, 87, 109, 29, '#fefaea', 9, '#0a0a0a'], ['t', 298, 108, 17, '#0a0a0a', '0:53', 800], ['b', 35, 132, 243, 13, '#fefaea', 6, '#0a0a0a'], ['l', 291, 134, 76, 1, 12, '#0a0a0a'], ['o', 49, 170, 14, '#1f7a68'], ['l', 72, 166, 96, 1, 12, '#555'], ['b', 188, 155, 147, 31, '#ffcf5a', 8, '#0a0a0a'], ['l', 212, 166, 108, 1, 12, '#0a0a0a'],
    ['b', 18, 216, 179, 82, '#4a3526', 11, '#0a0a0a'], ['t', 47, 237, 13, '#fefaea', 'CHAT', 800], ['b', 28, 247, 156, 39, '#fefaea', 6], ['l', 37, 262, 130, 1, 12, '#0a0a0a'], ['b', 208, 216, 178, 82, '#4a3526', 11, '#0a0a0a'], ['t', 243, 237, 13, '#fefaea', 'NOTES', 800], ['b', 220, 247, 48, 42, '#b32438', 4], ['b', 274, 247, 48, 42, '#8d8379', 4], ['b', 328, 247, 48, 42, '#247a48', 4],
    ...row(310, '#fb9a12', 'Gentle Dragon'), ...row(438, '#9a3cc4', 'Funny Detective'), ...row(565, '#3678f4', 'Smooth Balloon'),
    ['b', 0, 699, 402, 121, '#1e1e1e'], ['l', 18, 716, 196, 1, 12, '#ffcf5a'], ['b', 18, 740, 138, 54, '#fefaea', 11, '#0a0a0a'], ['t', 46, 773, 17, '#0a0a0a', 'ABSTAIN', 400], ['b', 169, 740, 216, 54, '#3768d4', 11, '#0a0a0a'], ['t', 200, 773, 17, '#ffffff', 'CONFIRM VOTE', 400]] },
  vero: { top: '#ffffff', bg: '#ffffff', font: 'Cormorant,serif', what: "the home page of Vero Photography, seen through the camera", items: [
    ['b', 0, 0, 402, 72, '#ffffff'], ['t', 16, 45, 28, '#2b2925', 'Vero', 500], ['o', 95, 36, 18, '#c9a96e'], ['t', 120, 45, 28, '#8d867a', 'Photography', 400], ['b', 354, 26, 24, 2, '#2b2925'], ['b', 354, 35, 24, 2, '#2b2925'], ['b', 354, 44, 24, 2, '#2b2925'],
    ['i', 0, 72, 402, 748, '#5d93bd'], ['b', 24, 110, 48, 2, '#c9a96e'], ['b', 24, 110, 2, 48, '#c9a96e'], ['b', 330, 110, 48, 2, '#c9a96e'], ['b', 376, 110, 2, 48, '#c9a96e'], ['l', 172, 734, 61, 1, 10, '#ffffff'], ['l', 30, 758, 120, 1, 10, '#ffffff'], ['l', 247, 758, 100, 1, 10, '#ffffff'], ['b', 190, 756, 22, 36, 'none', 11, '#c9a96e']] },
  wellinhaled: { top: '#ffffff', bg: '#ffffff', font: 'Geist,sans-serif', what: 'an ingredient score on Well Inhaled', items: [
    ['t', 16, 40, 27, '#3a3580', 'Well Inhaled', 900], ['b', 206, 13, 44, 33, '#ffffff', 16, '#8a8a8a'], ['b', 257, 13, 49, 33, '#e9e8f7', 16, '#8a8a8a'], ['o', 273, 29, 13, '#3a3580'], ['b', 313, 13, 73, 33, '#ffffff', 16, '#8a8a8a'], ['l', 327, 25, 46, 1, 12, '#222'], ['b', 0, 59, 402, 1, '#e5e5e5'],
    ...[16, 88, 255, 317].map((x): Item => ['l', x, 76, 46, 1, 12, '#777']), ['l', 158, 76, 76, 1, 12, '#111'], ['b', 148, 106, 97, 3, '#3a3580'],
    ['b', 15, 123, 371, 720, '#ffffff', 16, '#dcdcdc'], ['t', 33, 158, 17, '#0a0a0a', 'Ingredient score', 600], ['b', 271, 140, 99, 25, '#ffffff', 12, '#cfcfcf'], ['l', 292, 148, 66, 1, 12, '#777'], ['t', 32, 226, 50, '#bb4d00', '4', 600], ['l', 66, 219, 26, 1, 12, '#777'],
    ...Array.from({ length: 10 }, (_, i): Item => ['b', 108 + i * 26.4, 179, 24, 9, i < 4 ? '#ffb900' : '#ededed', 2]), ['l', 108, 201, 234, 2, 20, '#111'], ['l', 33, 255, 285, 2, 20, '#777'], ['l', 33, 295, 140, 1, 20, '#4147b4'], ['l', 55, 326, 310, 2, 20, '#777'], ['b', 33, 372, 337, 57, '#ffffff', 11, '#dcdcdc'], ['l', 70, 386, 250, 2, 20, '#111'],
    ['b', 33, 443, 337, 201, '#ffffff', 11, '#dcdcdc'], ...ingredient(443, '#ffe9b0', 62), ...ingredient(493, '#ededed', 130), ...ingredient(544, '#d7ecfb', 132), ...ingredient(594, '#d7ecfb', 140), ['b', 33, 657, 337, 103, '#f5f5f5', 11], ['l', 70, 676, 120, 1, 12, '#111'], ['b', 46, 714, 312, 10, '#d4d4d4', 4], ['b', 198, 714, 79, 10, '#5f59cc'], ...nav(760, '#8a8a8a', '#3a3580', 0)] },
  whathelped: { top: '#c5ebee', bg: '#e3f4f5', font: 'system-ui,sans-serif', what: 'Today in What Helped, with made-up data', items: [
    ['t', 16, 39, 25, '#0c2b30', 'Tuesday, Dec 15', 700], ['b', 270, 12, 72, 36, '#ffffff', 18], ['l', 284, 26, 44, 1, 12, '#0c2b30'], ['b', 358, 24, 18, 3, '#0c2b30'], ['b', 358, 33, 18, 3, '#0c2b30'], ['l', 16, 84, 110, 1, 12, '#6f8a8f'],
    ...dose(107, 'Starting Medication A', 'Medication A', '#257de0'), ['t', 312, 197, 23, '#0c2b30', '15 mg', 700], ...dose(334, 'Trying magnesium', 'Magnesium', '#f47230'), ['l', 280, 408, 88, 1, 12, '#6f8a8f'],
    ['l', 16, 562, 220, 1, 14, '#0a7784'], ['b', 16, 599, 369, 88, '#ffffff', 18], ['t', 33, 630, 17, '#0c2b30', 'Night recap', 500], ['l', 33, 643, 280, 2, 17, '#6f8a8f'], ['l', 16, 714, 60, 1, 12, '#6f8a8f'], ['b', 16, 737, 369, 60, '#ffffff', 18], ['t', 33, 764, 15, '#0c2b30', '6:30 PM', 700], ...nav(762, '#5d7a80', '#0a7784', 0)] },
  grumpyshib: { top: '#ffffff', bg: '#7d5cf5', font: "'Archivo Variable',sans-serif", what: 'the home page of GrumpyShib', items: [
    ['b', 0, 0, 402, 60, '#ffffff'], ['o', 34, 29, 16, '#f8a62a'], ['t', 56, 37, 22, '#8b5cf6', 'GrumpyShiba', 800], ['b', 352, 15, 30, 30, '#8b5cf6', 7], ['b', 20, 90, 148, 34, '#ffffff', 10], ['t', 27, 113, 19, '#7a5cf0', 'GrumpyShiba', 900], ['t', 175, 113, 19, '#ffffff', 'is a DeFi token made', 900], ['t', 20, 144, 19, '#ffffff', 'for kindness', 900],
    ['l', 20, 170, 346, 2, 17, '#ffffff'], ['l', 20, 222, 350, 2, 17, '#ffffff'], ['l', 20, 273, 342, 3, 17, '#ffffff'], ['l', 20, 342, 76, 1, 17, '#ffffff'], ['b', 81, 382, 240, 49, '#ffb15e', 10], ['t', 129, 412, 13, '#463c38', 'BUY ON PANCAKESWAP', 900], ['b', 81, 452, 240, 50, 'none', 5, '#ffffff'], ['t', 157, 482, 13, '#ffffff', 'HOW TO BUY?', 900], ['o', 201, 662, 121, '#ffffff'], ['o', 190, 650, 62, '#f8a62a']] },
  duotrackr: { top: '#fbfbfb', bg: '#fbfbfb', font: "'Archivo Variable',sans-serif", what: 'the DuoTrackr home page', items: [
    ['o', 38, 35, 13, '#58b82c'], ['t', 58, 42, 20, '#58b82c', 'Duo', 800], ['t', 98, 42, 20, '#777', 'Trackr', 800], ['b', 299, 16, 79, 38, '#ffffff', 10, '#e0e0e0'], ['l', 316, 30, 45, 1, 12, '#666'], ['b', 71, 150, 260, 34, '#eaf7ec', 17, '#bfe6c6'], ['l', 110, 162, 204, 1, 12, '#1f9d3f'],
    ['t', 37, 247, 35, '#0a0a0a', 'Grow your Duolingo', 800], ['t', 37, 287, 35, '#1f9d3f', 'community smarter', 800], ['l', 40, 328, 322, 4, 28, '#666'], ['b', 72, 472, 258, 48, '#5865f2', 10], ['t', 124, 501, 16, '#ffffff', 'Get started with Discord', 600], ['l', 98, 540, 207, 1, 12, '#666'],
    ['b', 24, 616, 354, 146, '#ffffff', 14, '#e0e0e0'], ['o', 55, 649, 10, '#1f9d3f'], ['t', 75, 655, 17, '#0a0a0a', 'Smart Follow', 700], ['l', 45, 679, 300, 3, 23, '#666'], ['b', 24, 786, 354, 60, '#ffffff', 14, '#e0e0e0'], ['l', 75, 812, 126, 1, 14, '#0a0a0a']] },
  neptolab: { top: '#eaf3fb', bg: '#eff3fb', font: "'Archivo Variable',sans-serif", what: 'the NeptoLab home page', items: [
    ['o', 42, 40, 18, '#0069b8'], ['t', 72, 47, 20, '#0f172a', 'Nepto', 700], ['t', 128, 47, 20, '#0e7490', 'Lab', 700], ['b', 349, 33, 18, 2, '#64748b'], ['b', 349, 39, 18, 2, '#64748b'], ['b', 349, 45, 18, 2, '#64748b'], ['b', 70, 159, 262, 33, '#ffffff', 16, '#9bdcea'], ['b', 77, 166, 61, 19, '#0e7490', 9], ['l', 146, 170, 152, 1, 11, '#334155'],
    ['t', 93, 251, 47, '#0f172a', 'Your Idea,', 750], ['t', 97, 296, 47, '#3b82f6', 'Built Fast', 750], ['l', 31, 336, 340, 3, 29, '#64748b'], ...pill(56, 439, 127), ...pill(191, 439, 155), ...pill(65, 481, 135), ...pill(208, 481, 129), ['b', 68, 547, 266, 56, '#1b7df2', 28], ['t', 100, 580, 16, '#ffffff', 'Talk about your project', 600], ['b', 68, 619, 208, 58, '#f5f8fd', 28, '#cbd5e1'], ['t', 101, 653, 16, '#475569', 'See How We Work', 600], ['o', 350, 768, 28, '#1b8fe8']] },
};

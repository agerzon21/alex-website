import type { ProjectId } from './projects';

/**
 * The layout of one real phone screen per project, 402 x 820. The sketch and the design are both drawn from it,
 * so they line up with the screenshot.
 *   b: box [x, y, w, h, fill, radius, stroke]   i: picture [x, y, w, h, fill, radius]   o: dot [cx, cy, r, fill]
 *   s: straight line [x1, y1, x2, y2, color]
 *   t: words [x, baseline, size, color, text, weight]   l: small print [x, y, width, lines, line height, color]
 */
export type Item =
  | ['b', number, number, number, number, string, number?, string?]
  | ['i', number, number, number, number, string, number?]
  | ['o', number, number, number, string]
  | ['t', number, number, number, string, string, number?]
  | ['l', number, number, number, number, number, string]
  | ['s', number, number, number, number, string];
export interface Screen { top: string; light?: boolean; /** The picture, when it isn't s-<id>. A new picture needs a new name, or people see the old one for a while. */ shot?: string; bg: string; font: string; what: string; items: Item[] }

const row = (y: number, c: string, name: string): Item[] => [['b', 18, y, 367, 116, '#ecd9a8', 11, '#0a0a0a'], ['b', 20, y + 2, 73, 112, c, 8], ['o', 56, y + 56, 27, '#fefaea'], ['b', 104, y + 40, 128, 25, c, 3, '#0a0a0a'], ['t', 111, y + 58, 14, '#0a0a0a', name, 800]];
const nav = (y: number, c: string, on: string, at: number): Item[] => [['b', 0, y, 402, 62, '#ffffff', 0, '#dfe5e8'], ...[50, 150, 251, 351].flatMap((x, i): Item[] => [['o', x, y + 20, 9, i === at ? on : c], ['l', x - 20, y + 42, 40, 1, 10, i === at ? on : c]])];
const dose = (y: number, name: string, item: string, dot: string): Item[] => [['b', 16, y, 369, 210, '#ffffff', 18], ['t', 33, y + 33, 20, '#0c2b30', name, 700], ['l', 33, y + 48, 130, 1, 12, '#6f8a8f'], ['o', 39, y + 83, 5, dot], ['t', 51, y + 89, 16, '#0c2b30', item, 700], ['l', 51, y + 103, 160, 1, 12, '#6f8a8f'], ['b', 29, y + 156, 168, 45, '#0a7784', 11], ['t', 82, y + 184, 16, '#ffffff', 'Log dose', 700], ['b', 205, y + 156, 168, 45, '#b5e4e6', 11], ['t', 256, y + 184, 16, '#0c5a64', 'How I feel', 700]];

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
  wellinhaled: { top: '#ffffff', bg: '#06191d', font: 'Geist,sans-serif', what: 'the home page of Well Inhaled', items: [
    ['b', 0, 0, 402, 59, '#ffffff'], ['t', 16, 40, 27, '#3a3580', 'Well Inhaled', 900], ['b', 209, 12, 45, 33, '#ffffff', 16, '#8a8a8a'], ['b', 261, 12, 49, 33, '#e9e8f7', 16, '#8a8a8a'], ['o', 277, 28, 12, '#3a3580'], ['b', 316, 12, 73, 33, '#ffffff', 16, '#8a8a8a'], ['l', 330, 24, 46, 1, 12, '#222'],
    ['t', 119, 121, 40, '#ffffff', 'Low- and', 600], ['t', 99, 163, 40, '#ffffff', 'no-nicotine', 600], ['t', 44, 205, 40, '#ffffff', 'vapes, compared.', 600], ['l', 50, 234, 301, 2, 25, '#cfd8da'],
    ['b', 16, 297, 369, 57, '#24363b', 16, '#6d7c80'], ['o', 42, 324, 8, '#cfd8da'], ['l', 67, 321, 195, 1, 12, '#cfd8da'],
    ['b', 185, 358, 34, 54, '#1b1c24', 12], ['b', 162, 410, 79, 13, '#1b1c24', 4], ['b', 148, 423, 106, 88, '#2a5f57', 14], ['b', 149, 458, 104, 50, '#93e2bd'], ['b', 142, 506, 119, 171, '#2fa37f', 18], ['b', 161, 528, 81, 106, '#0b0b12', 16], ['t', 176, 591, 33, '#ffffff', '0%', 600], ['b', 176, 609, 37, 4, '#93e2bd', 2],
    ['b', 16, 689, 171, 45, '#ffffff', 22], ['o', 39, 711, 13, '#3fc79a'], ['t', 61, 717, 16, '#111111', 'Mint & menthol', 500], ['b', 196, 689, 180, 45, '#163437', 22, '#48696c'], ['o', 218, 711, 13, '#f06ab5'], ['t', 240, 717, 16, '#ffffff', 'Dessert & candy', 500], ...nav(760, '#8a8a8a', '#3a3580', 0)] },
  whathelped: { top: '#c5ebee', bg: '#e3f4f5', font: 'system-ui,sans-serif', what: 'Today in What Helped, with made-up data', items: [
    ['t', 16, 39, 25, '#0c2b30', 'Tuesday, Dec 15', 700], ['b', 270, 12, 72, 36, '#ffffff', 18], ['l', 284, 26, 44, 1, 12, '#0c2b30'], ['b', 358, 24, 18, 3, '#0c2b30'], ['b', 358, 33, 18, 3, '#0c2b30'], ['l', 16, 84, 110, 1, 12, '#6f8a8f'],
    ...dose(107, 'Starting Medication A', 'Medication A', '#257de0'), ['t', 312, 197, 23, '#0c2b30', '15 mg', 700], ...dose(334, 'Trying magnesium', 'Magnesium', '#f47230'), ['l', 280, 408, 88, 1, 12, '#6f8a8f'],
    ['l', 16, 562, 220, 1, 14, '#0a7784'], ['b', 16, 599, 369, 88, '#ffffff', 18], ['t', 33, 630, 17, '#0c2b30', 'Night recap', 500], ['l', 33, 643, 280, 2, 17, '#6f8a8f'], ['l', 16, 714, 60, 1, 12, '#6f8a8f'], ['b', 16, 737, 369, 60, '#ffffff', 18], ['t', 33, 764, 15, '#0c2b30', '6:30 PM', 700], ...nav(762, '#5d7a80', '#0a7784', 0)] },
  grumpyshib: { top: '#ffffff', bg: '#7d5cf5', font: "'Archivo Variable',sans-serif", what: 'the home page of GrumpyShib', items: [
    ['b', 0, 0, 402, 60, '#ffffff'], ['o', 34, 29, 16, '#f8a62a'], ['t', 56, 37, 22, '#8b5cf6', 'GrumpyShiba', 800], ['b', 352, 15, 30, 30, '#8b5cf6', 7], ['b', 20, 90, 148, 34, '#ffffff', 10], ['t', 27, 113, 19, '#7a5cf0', 'GrumpyShiba', 900], ['t', 175, 113, 19, '#ffffff', 'is a DeFi token made', 900], ['t', 20, 144, 19, '#ffffff', 'for kindness', 900],
    ['l', 20, 170, 346, 2, 17, '#ffffff'], ['l', 20, 222, 350, 2, 17, '#ffffff'], ['l', 20, 273, 342, 3, 17, '#ffffff'], ['l', 20, 342, 76, 1, 17, '#ffffff'], ['b', 81, 382, 240, 49, '#ffb15e', 10], ['t', 129, 412, 13, '#463c38', 'BUY ON PANCAKESWAP', 900], ['b', 81, 452, 240, 50, 'none', 5, '#ffffff'], ['t', 157, 482, 13, '#ffffff', 'HOW TO BUY?', 900], ['o', 201, 662, 121, '#ffffff'], ['o', 190, 650, 62, '#f8a62a']] },
  duotrackr: { top: '#07090c', light: true, bg: '#07090c', shot: 's-duotrackr-2', font: "'Archivo Variable',sans-serif", what: 'the DuoTrackr home page, where its owl picks people to follow', items: [
    ['o', 34, 30, 13, '#57b82b'], ['o', 50, 30, 13, '#1c86e0'], ['t', 72, 39, 21, '#70d837', 'Duo', 800], ['t', 112, 39, 21, '#eef2f4', 'Trackr', 800], ['b', 205, 18, 41, 28, '#12181f', 14, '#56626d'], ['b', 252, 18, 49, 28, '#12181f', 14, '#56626d'], ['o', 266, 32, 10, '#eef2f4'], ['b', 308, 12, 74, 38, '#5865f2', 12], ['t', 320, 36, 15, '#ffffff', 'Sign in', 700],
    ['t', 20, 107, 40, '#eef2f4', 'The social side', 850], ['t', 20, 150, 40, '#eef2f4', 'of Duolingo,', 850], ['t', 20, 192, 40, '#70d837', 'handled.', 850], ['l', 20, 227, 358, 3, 28, '#a3b1bd'],
    ...[[174, 390], [241, 402], [322, 435], [352, 490], [101, 525], [62, 580]].map(([x, y]): Item => ['s', 206, 490, x, y, '#70d837']),
    ...[[39, 355], [110, 355], [203, 341], [343, 389], [65, 481], [296, 559], [204, 613], [268, 613], [343, 600], [21, 609]].map(([x, y]): Item => ['o', x, y, 11, '#26313b']),
    ...[[174, 390, '#1c86e0'], [241, 402, '#f29d1f'], [322, 435, '#e8518d'], [352, 490, '#7c5cf0'], [101, 525, '#57b82b'], [62, 580, '#e8518d']].map(([x, y, c]): Item => ['o', x as number, y as number, 15, c as string]),
    ['o', 182, 492, 44, '#57b82b'], ['o', 228, 492, 44, '#1c86e0'], ['o', 183, 489, 22, '#ffffff'], ['o', 229, 489, 22, '#ffffff'], ['o', 185, 490, 10, '#123a5c'], ['o', 226, 490, 10, '#123a5c'], ['o', 206, 501, 6, '#ffb800'],
    ['l', 86, 675, 148, 1, 12, '#eef2f4'], ['l', 242, 675, 72, 1, 12, '#a3b1bd'], ['b', 20, 708, 362, 60, '#70d837', 17], ['t', 143, 744, 18, '#0b1206', 'Try the demo', 750], ['l', 95, 787, 212, 1, 12, '#a3b1bd']] },
  neptolab: { top: '#020618', light: true, bg: '#020618', shot: 's-neptolab-2', font: "'Archivo Variable',sans-serif", what: 'the work on the NeptoLab site, with Vero Photography on the laptop', items: [
    ['o', 42, 40, 18, '#0b76c6'], ['t', 72, 47, 20, '#ffffff', 'Nepto', 700], ['t', 128, 47, 20, '#22d3ee', 'Lab', 700], ['b', 349, 33, 18, 2, '#94a3b8'], ['b', 349, 39, 18, 2, '#94a3b8'], ['b', 349, 45, 18, 2, '#94a3b8'], ['b', 0, 80, 402, 2, '#111a30'],
    ['b', 142, 146, 14, 11, '#22d3ee', 3], ['t', 165, 157, 13, '#22d3ee', 'SHOWCASE', 700], ['t', 66, 210, 33, '#ffffff', 'Client', 750], ['t', 166, 210, 33, '#4f7df5', 'Showcase', 750], ['l', 37, 251, 328, 2, 28, '#94a3b8'], ['l', 187, 307, 28, 1, 28, '#94a3b8'],
    ['b', 40, 406, 322, 136, '#131c30', 6], ['b', 60, 384, 283, 194, '#3b1226', 12, '#1f2937'], ['b', 86, 413, 218, 18, '#ffffff', 4], ['i', 86, 431, 218, 114, '#8fb0bd', 4], ['b', 28, 577, 346, 13, '#2b3140', 7], ['b', 173, 577, 56, 5, '#4a5162', 3],
    ['o', 73, 652, 5, '#334155'], ['o', 99, 652, 5, '#334155'], ['b', 119, 648, 32, 9, '#06b6d4', 5], ...[171, 197, 223, 249, 276, 302, 328].map((x): Item => ['o', x, 652, 5, '#334155']), ['o', 350, 768, 28, '#0b8fea']] },
};

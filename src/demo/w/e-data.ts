/** Made-up data shared by group e's widgets (brain, chart). Fernway's catalog, built the same way every time. */
export type Kind = 'Tree' | 'Shrub' | 'Perennial' | 'Fern' | 'Grass';
export type Light = 'Sun' | 'Part shade' | 'Shade';
export interface Plant { id: string; name: string; kind: Kind; light: Light; height: number; water: string; price: number; pets: boolean }

export const KINDS: readonly Kind[] = ['Tree', 'Shrub', 'Perennial', 'Fern', 'Grass'];
export const LIGHTS: readonly Light[] = ['Sun', 'Part shade', 'Shade'];

/** [plant, light it likes, height range in ft, pet safe]. Made up for the demo. */
const BASE: Record<Kind, [string, Light, number, number, boolean][]> = {
  Tree: [['Redbud', 'Sun', 15, 25, true], ['Serviceberry', 'Part shade', 12, 20, true], ['Dogwood', 'Part shade', 15, 22, true], ['Paperbark maple', 'Sun', 18, 28, true], ['River birch', 'Sun', 30, 40, true], ['Pawpaw', 'Shade', 15, 22, true], ['Crabapple', 'Sun', 12, 18, false], ['Sweetbay magnolia', 'Part shade', 12, 20, true], ['Witch hazel', 'Part shade', 10, 15, true], ['Fringe tree', 'Sun', 12, 20, true]],
  Shrub: [['Oakleaf hydrangea', 'Part shade', 4, 7, false], ['Viburnum', 'Sun', 5, 9, true], ['Boxwood', 'Part shade', 2, 5, false], ['Lilac', 'Sun', 6, 10, true], ['Summersweet', 'Part shade', 3, 6, true], ['Ninebark', 'Sun', 4, 8, true], ['Spicebush', 'Shade', 5, 9, true], ['Winterberry', 'Sun', 4, 8, false], ['Azalea', 'Part shade', 2, 5, false], ['Blueberry', 'Sun', 3, 6, true]],
  Perennial: [['Hosta', 'Shade', 1, 3, false], ['Coneflower', 'Sun', 2, 4, true], ['Salvia', 'Sun', 1, 3, true], ['Daylily', 'Sun', 1, 3, false], ['Aster', 'Sun', 2, 4, true], ['Bee balm', 'Sun', 2, 4, true], ['Coral bells', 'Part shade', 1, 2, true], ['Astilbe', 'Shade', 1, 3, true], ['Black-eyed Susan', 'Sun', 2, 3, true], ['Bleeding heart', 'Shade', 1, 3, false], ['Catmint', 'Sun', 1, 3, true], ['Phlox', 'Part shade', 2, 4, true]],
  Fern: [['Ostrich fern', 'Shade', 3, 5, true], ['Lady fern', 'Shade', 2, 3, true], ['Maidenhair fern', 'Shade', 1, 2, true], ['Painted fern', 'Part shade', 1, 2, true], ['Christmas fern', 'Shade', 1, 2, true], ['Cinnamon fern', 'Part shade', 2, 4, true], ['Autumn fern', 'Part shade', 1, 3, true], ['Hay-scented fern', 'Part shade', 1, 2, true]],
  Grass: [['Switchgrass', 'Sun', 3, 6, true], ['Little bluestem', 'Sun', 2, 4, true], ['Blue fescue', 'Sun', 1, 1, true], ['Feather reed grass', 'Sun', 3, 5, true], ['Prairie dropseed', 'Sun', 2, 3, true], ['Japanese forest grass', 'Shade', 1, 2, true], ['Sedge', 'Part shade', 1, 2, true], ['Fountain grass', 'Sun', 2, 4, true]],
};
const WATER = ['Once a week', 'Twice a week', 'When the top inch is dry', 'Every few days in summer'];
const PRICE_BASE: Record<Kind, number> = { Tree: 85, Shrub: 38, Perennial: 14, Fern: 16, Grass: 13 };
/** Amounts a demo never shows. */
const NOT = new Set([10, 12, 20, 25, 49, 50, 99, 149, 200, 300, 350, 400, 490, 500, 600, 1000, 1200, 1400, 1490, 3900]);
const safePrice = (n: number) => { while (NOT.has(n)) n += 3; return n; };

export const PLANTS: Plant[] = KINDS.flatMap((kind, k) => BASE[kind].map(([name, light, lo, hi, pets], i) => {
  const n = i * 7 + k * 3;
  return { id: name.toLowerCase().replace(/[^a-z]+/g, '-'), name, kind, light, height: lo + (n % (hi - lo + 1)), water: WATER[n % WATER.length], price: safePrice(PRICE_BASE[kind] + ((n * 5) % (kind === 'Tree' ? 60 : 24))), pets };
}));

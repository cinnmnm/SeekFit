import type { Clothing, Outfit } from './types.ts';

export type ClothingFilter = { text: string; categories: string[]; colors: string[]; materials: string[]; sizes: string[]; statuses: string[]; tags: string[] };
export type OutfitFilter = {
  text: string; clothingIds: string[]; match: 'all' | 'any'; styles: string[]; occasions: string[];
  temperatures: string[]; weathers: string[]; tags: string[]; onlyAvailable: boolean;
};
/** 'own' is the order the user made by moving items. */
export type Sort = 'own' | 'newest' | 'most' | 'least' | 'recent';

export const noClothingFilter: ClothingFilter = { text: '', categories: [], colors: [], materials: [], sizes: [], statuses: [], tags: [] };
export const noOutfitFilter: OutfitFilter = { text: '', clothingIds: [], match: 'all', styles: [], occasions: [], temperatures: [], weathers: [], tags: [], onlyAvailable: false };

/** Within one group any choice is enough; every group that has choices must match. */
const hits = (chosen: string[], values: string[]) => chosen.length === 0 || chosen.some((c) => values.includes(c));
const contains = (text: string, ...fields: string[]) => {
  const words = text.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const all = fields.join(' ').toLowerCase();
  return words.every((w) => all.includes(w));
};

export const filterClothes = (list: Clothing[], f: ClothingFilter) =>
  list.filter((c) =>
    contains(f.text, c.name, c.category, c.brand, c.notes, ...c.colors, ...c.materials, ...c.tags) &&
    hits(f.categories, [c.category]) && hits(f.colors, c.colors) && hits(f.materials, c.materials) &&
    hits(f.sizes, [c.size]) && hits(f.statuses, [c.status]) && hits(f.tags, c.tags));

export const isWearable = (o: Outfit, clothes: Map<string, Clothing>) =>
  o.clothingIds.every((id) => (clothes.get(id)?.status ?? 'available') === 'available');

export const filterOutfits = (list: Outfit[], f: OutfitFilter, clothes: Map<string, Clothing>) =>
  list.filter((o) => {
    const pieces = o.clothingIds.map((id) => clothes.get(id)?.name ?? '');
    const has = (id: string) => o.clothingIds.includes(id);
    return contains(f.text, o.name, o.notes, ...o.styles, ...o.occasions, ...o.tags, ...pieces) &&
      (f.clothingIds.length === 0 || (f.match === 'all' ? f.clothingIds.every(has) : f.clothingIds.some(has))) &&
      hits(f.styles, o.styles) && hits(f.occasions, o.occasions) && hits(f.temperatures, o.temperatures) &&
      hits(f.weathers, o.weathers) && hits(f.tags, o.tags) && (!f.onlyAvailable || isWearable(o, clothes));
  });

export const sortItems = <T extends { createdAt: number; position: number | null; worn: number; lastWorn: string | null }>(list: T[], by: Sort): T[] =>
  [...list].sort((a, b) => {
    // New items have no place yet and come first.
    if (by === 'own') return (a.position ?? -1) - (b.position ?? -1) || b.createdAt - a.createdAt;
    if (by === 'most') return b.worn - a.worn || b.createdAt - a.createdAt;
    if (by === 'least') return a.worn - b.worn || a.createdAt - b.createdAt;
    if (by === 'recent') return (b.lastWorn ?? '').localeCompare(a.lastWorn ?? '') || b.createdAt - a.createdAt;
    return b.createdAt - a.createdAt;
  });

/** Puts an item where another one is now. The list may be filtered: hidden items keep their neighbours. */
export const moveItem = (ids: string[], id: string, target: string): string[] => {
  const from = ids.indexOf(id), to = ids.indexOf(target);
  if (from < 0 || to < 0 || from === to) return ids;
  const rest = ids.filter((x) => x !== id);
  rest.splice(rest.indexOf(target) + (from < to ? 1 : 0), 0, id);
  return rest;
};

export const countFilters = (f: ClothingFilter | OutfitFilter) =>
  Object.entries(f).reduce((n, [k, v]) => n + (k === 'text' || k === 'match' ? 0 : Array.isArray(v) ? v.length : v ? 1 : 0), 0);

/** A short row of clothes: the chosen ones, then the last searched, then the rest. Nothing chosen is ever left out. */
export const recentFirst = <T extends { id: string }>(items: T[], first: string[], recent: string[], chosen: string[], max: number): T[] => {
  const byId = new Map(items.map((c) => [c.id, c]));
  const row = [...new Set([...first, ...recent, ...items.map((c) => c.id)])].filter((id) => byId.has(id)).slice(0, max);
  return [...chosen.filter((id) => byId.has(id) && !row.includes(id)), ...row].map((id) => byId.get(id)!);
};

import type { Clothing, Piece } from './types.ts';

/** Shapes as width divided by height: a clothing photo, and an outfit, which is as tall as a standing person. */
export const PIECE_SHAPE = 3 / 4;
export const OUTFIT_SHAPE = 1430 / 3614;

const clamp = (v: number, min: number, max: number) => Math.min(max, Math.max(min, v));
/** A piece's height as a part of the canvas height. */
export const heightOf = (w: number) => (w / PIECE_SHAPE) * OUTFIT_SHAPE;

/** Reads a saved arrangement. Anything damaged is left out. */
export const parseLayout = (json: string | null | undefined): Piece[] | null => {
  let list: unknown;
  try { list = JSON.parse(json || 'null'); } catch { return null; }
  if (!Array.isArray(list)) return null;
  const good = list.filter((p): p is Piece => !!p && typeof p.id === 'string' && [p.x, p.y, p.w, p.r].every(Number.isFinite));
  return good.length ? good.map(({ id, x, y, w, r }) => ({ id, x: clamp(x, 0, 1), y: clamp(y, 0, 1), w: clamp(w, SMALLEST, LARGEST), r })) : null;
};
const SMALLEST = 0.12, LARGEST = 1.8;

const LEGS = ['Trousers', 'Shorts', 'Skirts'], OUTER = ['Jackets', 'Coats'], TOP = ['Tops', 'Knitwear', 'Suits', 'Sportswear'];

/** Lays clothes out the way they are worn. Later ones lie on top. */
export const arrange = (clothes: Pick<Clothing, 'id' | 'category'>[]): Piece[] => {
  const row = (list: typeof clothes, y: number, one: number, more: number): Piece[] =>
    list.map((c, i) => ({ id: c.id, x: list.length === 1 ? 0.5 : 0.3 + (0.4 * i) / (list.length - 1), y, w: list.length === 1 ? one : more, r: 0 }));
  const pick = (...names: string[]) => clothes.filter((c) => names.includes(c.category));
  const upper = pick(...TOP), outer = pick(...OUTER), known = [...TOP, ...OUTER, ...LEGS, 'Dresses', 'Footwear'];
  return [
    ...row(pick(...LEGS), 0.6, 0.8, 0.62),
    ...row(pick('Dresses'), 0.42, 0.95, 0.7),
    ...row([...upper, ...outer], 0.24, 0.8, 0.64),
    ...row(pick('Footwear'), 0.88, 0.5, 0.42),
    ...clothes.filter((c) => !known.includes(c.category)).map((c, i) => ({ id: c.id, x: i % 2 ? 0.18 : 0.82, y: clamp(0.5 + 0.14 * Math.floor(i / 2), 0, 0.9), w: 0.34, r: 0 })),
  ];
};

/** The arrangement for the clothes an outfit has now: removed ones disappear, new ones get their usual place on top. */
export const fitLayout = (layout: Piece[] | null, clothes: Pick<Clothing, 'id' | 'category'>[]): Piece[] => {
  if (!layout) return arrange(clothes);
  const kept = layout.filter((p) => clothes.some((c) => c.id === p.id));
  return [...kept, ...arrange(clothes).filter((p) => !kept.some((k) => k.id === p.id))];
};

export type Point = { x: number; y: number };
type Stage = { width: number; height: number };

/** The topmost piece under a point on the canvas, in the units of stage. */
export const pieceAt = (layout: Piece[], at: Point, stage: Stage): Piece | null => {
  const inside = (p: Piece) => {
    const dx = at.x - p.x * stage.width, dy = at.y - p.y * stage.height, a = (-p.r * Math.PI) / 180;
    // Small pieces can still be caught with a finger.
    const w = Math.max(p.w * stage.width, 44), h = Math.max(heightOf(p.w) * stage.height, 44);
    return Math.abs(dx * Math.cos(a) - dy * Math.sin(a)) <= w / 2 && Math.abs(dx * Math.sin(a) + dy * Math.cos(a)) <= h / 2;
  };
  return layout.findLast(inside) ?? null;
};

/** Moves a piece with one finger, or moves, resizes and turns it with two. */
export const dragPiece = (p: Piece, from: Point[], to: Point[], stage: Stage): Piece => {
  const mid = (l: Point[]) => ({ x: l.reduce((s, t) => s + t.x, 0) / l.length, y: l.reduce((s, t) => s + t.y, 0) / l.length });
  const a = mid(from), b = mid(to);
  const moved = { ...p, x: clamp(p.x + (b.x - a.x) / stage.width, 0, 1), y: clamp(p.y + (b.y - a.y) / stage.height, 0, 1) };
  if (from.length < 2 || to.length < 2) return moved;
  const span = (l: Point[]) => Math.hypot(l[1].x - l[0].x, l[1].y - l[0].y), angle = (l: Point[]) => Math.atan2(l[1].y - l[0].y, l[1].x - l[0].x);
  let r = p.r + ((angle(to) - angle(from)) * 180) / Math.PI;
  r = ((((r + 180) % 360) + 360) % 360) - 180;
  // Nearly upright becomes upright.
  return { ...moved, w: clamp((p.w * span(to)) / Math.max(1, span(from)), SMALLEST, LARGEST), r: Math.abs(r) < 4 ? 0 : r };
};

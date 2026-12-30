/** A part of a photo. All values are 0–1 of its width or height. */
export type Rect = { x: number; y: number; w: number; h: number };
/** What the finger holds: a corner or side (-1 left or top, 1 right or bottom), or 0, 0 for the whole frame. */
export type Grip = { x: -1 | 0 | 1; y: -1 | 0 | 1 };

export const WHOLE: Rect = { x: 0, y: 0, w: 1, h: 1 };
const MIN = 0.1;
const clamp = (n: number, lo: number, hi: number) => Math.min(Math.max(n, lo), Math.max(lo, hi));

export const isWhole = (r: Rect) => r.w > 0.995 && r.h > 0.995;

/** The largest frame with a fixed shape in the middle of r. The shape is width / height in the same 0–1 units. */
export const fitIn = (r: Rect, shape: number): Rect => {
  const w = Math.min(r.w, r.h * shape), h = w / shape;
  return { x: r.x + (r.w - w) / 2, y: r.y + (r.h - h) / 2, w, h };
};

const side = (start: number, length: number, grip: number, d: number): [number, number] => {
  if (grip === 1) return [start, clamp(length + d, MIN, 1 - start)];
  if (grip === -1) { const end = start + length, from = clamp(start + d, 0, end - MIN); return [from, end - from]; }
  return [start, length];
};

/** The frame after a drag from r. It never leaves the photo. With a shape, only corners change its size. */
export const dragCrop = (r: Rect, grip: Grip, dx: number, dy: number, shape: number | null): Rect => {
  if (!grip.x && !grip.y) return { ...r, x: clamp(r.x + dx, 0, 1 - r.w), y: clamp(r.y + dy, 0, 1 - r.h) };
  if (!shape) {
    const [x, w] = side(r.x, r.w, grip.x, dx), [y, h] = side(r.y, r.h, grip.y, dy);
    return { x, y, w, h };
  }
  // The opposite corner stays in place.
  const right = r.x + r.w, bottom = r.y + r.h;
  const max = Math.min(grip.x > 0 ? 1 - r.x : right, (grip.y > 0 ? 1 - r.y : bottom) * shape);
  const w = clamp((r.w + grip.x * dx + (r.h + grip.y * dy) * shape) / 2, Math.min(max, Math.max(MIN, MIN * shape)), max), h = w / shape;
  return { x: grip.x > 0 ? r.x : right - w, y: grip.y > 0 ? r.y : bottom - h, w, h };
};

/** The frame in whole pixels, inside the photo. */
export const toPixels = (r: Rect, width: number, height: number) => {
  const originX = clamp(Math.round(r.x * width), 0, width - 1), originY = clamp(Math.round(r.y * height), 0, height - 1);
  return { originX, originY, width: clamp(Math.round(r.w * width), 1, width - originX), height: clamp(Math.round(r.h * height), 1, height - originY) };
};

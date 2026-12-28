/** Colour changes to a photo. Every value goes from -100 to 100, and 0 changes nothing. */
export const ADJUSTMENTS = {
  brightness: 'Brightness', contrast: 'Contrast', highlights: 'Highlights', shadows: 'Shadows', saturation: 'Saturation', warmth: 'Warmth', tint: 'Tint',
} as const;
export type Adjustment = keyof typeof ADJUSTMENTS;
export type Colours = Record<Adjustment, number>;
const KEYS = Object.keys(ADJUSTMENTS) as Adjustment[];

export const unchanged = Object.fromEntries(KEYS.map((k) => [k, 0])) as Colours;
export const isUnchanged = (c: Colours) => KEYS.every((k) => c[k] === 0);

/** Reads saved values. Anything unknown or damaged counts as 0. */
export const parseColours = (json: string | null | undefined): Colours => {
  let o: Record<string, unknown> | null = null;
  try { o = JSON.parse(json || 'null'); } catch { /* damaged */ }
  return Object.fromEntries(KEYS.map((k) => { const v = Number(o?.[k]); return [k, Number.isFinite(v) ? Math.round(Math.min(100, Math.max(-100, v))) : 0]; })) as Colours;
};

const clamp = (x: number) => Math.min(1, Math.max(0, x));
/** Moves dark tones up or down and leaves black, white and bright tones alone. Never turns the order of tones around. */
const lift = (x: number, by: number) => clamp(x + by * (by > 0 ? 2 : 1) * x * (1 - x) ** 3);

/** What the phone needs to change a photo: the new value of every red, green and blue value, then the saturation in thousandths. */
export const recipe = (c: Colours): number[] => {
  const v = (k: Adjustment) => c[k] / 100;
  const gains = [1 + 0.22 * v('warmth') + 0.07 * v('tint'), 1 + 0.03 * v('warmth') - 0.16 * v('tint'), 1 - 0.22 * v('warmth') + 0.07 * v('tint')];
  const tone = (start: number) => {
    let x = clamp(start) ** (2 ** -v('brightness'));
    x = lift(x, v('shadows'));
    x = 1 - lift(1 - x, -v('highlights'));
    return clamp(0.5 + (x - 0.5) * (1 + v('contrast') * (v('contrast') > 0 ? 1 : 0.7)));
  };
  return [...gains.flatMap((g) => Array.from({ length: 256 }, (_, i) => Math.round(tone((i / 255) * g) * 255))), Math.round((1 + v('saturation')) * 1000)];
};

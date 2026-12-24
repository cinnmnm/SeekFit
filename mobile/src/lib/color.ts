/** h: 0–360, s and v: 0–1. */
export type Hsv = { h: number; s: number; v: number };

/** Accepts "#7B2D4B", "7b2d4b" and the short "#abc". Returns "#rrggbb", or null if it is not a colour. */
export const parseHex = (text: string): string | null => {
  const t = text.trim().replace(/^#/, '').toLowerCase();
  if (/^[0-9a-f]{6}$/.test(t)) return `#${t}`;
  if (/^[0-9a-f]{3}$/.test(t)) return `#${[...t].map((c) => c + c).join('')}`;
  return null;
};

export const rgbToHex = (r: number, g: number, b: number) => `#${[r, g, b].map((x) => Math.round(x).toString(16).padStart(2, '0')).join('')}`;

export const hsvToHex = ({ h, s, v }: Hsv) => {
  const f = (n: number) => { const k = (n + h / 60) % 6; return (v - v * s * Math.max(0, Math.min(k, 4 - k, 1))) * 255; };
  return rgbToHex(f(5), f(3), f(1));
};

export const hexToHsv = (hex: string): Hsv => {
  const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255);
  const v = Math.max(r, g, b), d = v - Math.min(r, g, b);
  const h = !d ? 0 : v === r ? ((g - b) / d + 6) % 6 : v === g ? (b - r) / d + 2 : (r - g) / d + 4;
  return { h: h * 60, s: v ? d / v : 0, v };
};

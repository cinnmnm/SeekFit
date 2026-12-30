import { unzlibSync } from 'fflate';

export type Pixels = { width: number; height: number; channels: 3 | 4; data: Uint8Array };

/** Reads the 8-bit RGB(A) PNG files that Android writes. */
export const decodePng = (file: Uint8Array): Pixels => {
  const view = new DataView(file.buffer, file.byteOffset, file.byteLength);
  let width = 0, height = 0, channels: 3 | 4 = 4;
  const parts: Uint8Array[] = [];
  for (let at = 8; at < file.length;) {
    const size = view.getUint32(at), type = String.fromCharCode(...file.subarray(at + 4, at + 8)), body = at + 8;
    if (type === 'IHDR') {
      width = view.getUint32(body); height = view.getUint32(body + 4);
      const [depth, color, , , interlaced] = file.subarray(body + 8, body + 13);
      if (depth !== 8 || (color !== 2 && color !== 6) || interlaced) throw new Error('This picture cannot be read.');
      channels = color === 2 ? 3 : 4;
    } else if (type === 'IDAT') parts.push(file.subarray(body, body + size));
    else if (type === 'IEND') break;
    at = body + size + 4;
  }
  const packed = new Uint8Array(parts.reduce((n, p) => n + p.length, 0));
  parts.reduce((n, p) => { packed.set(p, n); return n + p.length; }, 0);
  const raw = unzlibSync(packed), row = width * channels, data = new Uint8Array(row * height);
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)];
    for (let x = 0; x < row; x++) {
      const i = y * row + x;
      const a = x >= channels ? data[i - channels] : 0, b = y ? data[i - row] : 0, c = x >= channels && y ? data[i - row - channels] : 0;
      let guess = 0;
      if (filter === 1) guess = a;
      else if (filter === 2) guess = b;
      else if (filter === 3) guess = (a + b) >> 1;
      else if (filter === 4) { const p = a + b - c, pa = Math.abs(p - a), pb = Math.abs(p - b), pc = Math.abs(p - c); guess = pa <= pb && pa <= pc ? a : pb <= pc ? b : c; }
      data[i] = raw[y * (row + 1) + 1 + x] + guess;
    }
  }
  return { width, height, channels, data };
};

/** x and y go from 0 to 1. Null where the background was removed. */
export const pixelAt = ({ width, height, channels, data }: Pixels, x: number, y: number): [number, number, number] | null => {
  const i = (Math.min(height - 1, Math.floor(y * height)) * width + Math.min(width - 1, Math.floor(x * width))) * channels;
  if (channels === 4 && data[i + 3] < 128) return null;
  return [data[i], data[i + 1], data[i + 2]];
};

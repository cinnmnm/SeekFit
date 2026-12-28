import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { test } from 'node:test';
import { deflateSync } from 'node:zlib';
import { createRepo, type Db } from '../src/data/repo.ts';
import { ADJUSTMENTS, isUnchanged, parseColours, recipe, unchanged, type Adjustment } from '../src/lib/adjust.ts';
import { arrange, dragPiece, fitLayout, parseLayout, pieceAt } from '../src/lib/canvas.ts';
import { planReminders } from '../src/lib/reminder.ts';
import { countPhotos, photosIn, withoutDeleted } from '../src/lib/cloud.ts';
import { hexToHsv, hsvToHex, parseHex } from '../src/lib/color.ts';
import { addDays, daysBetween, relativeDay, toDay, weekMonth, weekStart } from '../src/lib/dates.ts';
import { dragCrop, fitIn, toPixels, WHOLE, type Grip } from '../src/lib/crop.ts';
import { filterClothes, filterOutfits, noClothingFilter, noOutfitFilter, recentFirst, moveItem, sortItems } from '../src/lib/filters.ts';
import { decodePng, pixelAt } from '../src/lib/png.ts';
import type { ClothingInput, DayWeather, OutfitInput } from '../src/lib/types.ts';
import { matchesWeather, temperatureTag, weatherTags } from '../src/lib/weather.ts';

const piece = (name: string, x: Partial<ClothingInput> = {}): ClothingInput =>
  ({ name, category: 'Tops', size: '', brand: '', price: null, purchaseDate: null, notes: '', status: 'available', photoId: null, colors: [], materials: [], care: [], tags: [], ...x });
const look = (name: string, clothingIds: string[], x: Partial<OutfitInput> = {}): OutfitInput =>
  ({ name, notes: '', photoId: null, clothingIds, layout: null, styles: [], occasions: [], temperatures: [], weathers: [], tags: [], ...x });

const setup = async (day = '2026-06-10') => {
  const s = new DatabaseSync(':memory:');
  const db: Db = {
    execAsync: async (q) => { s.exec(q); },
    runAsync: async (q, p) => s.prepare(q).run(...p),
    getAllAsync: async (q, p) => s.prepare(q).all(...p) as any,
    withTransactionAsync: async (w) => { s.exec('BEGIN'); try { await w(); s.exec('COMMIT'); } catch (e) { s.exec('ROLLBACK'); throw e; } },
  };
  let n = 0;
  const clock = { t: 1, day, now: () => clock.t++, today: () => clock.day };
  const repo = createRepo(db, () => `id${++n}`, clock);
  await repo.migrate();
  return { repo, clock };
};
const byId = <T extends { id: string }>(l: T[]) => new Map(l.map((x) => [x.id, x]));

test('days follow the local clock, also just after midnight', () => {
  assert.equal(toDay(new Date(2026, 5, 10, 0, 30)), '2026-06-10');
  assert.equal(toDay(new Date(2026, 5, 10, 23, 59)), '2026-06-10');
});
test('day arithmetic survives daylight saving and year ends', () => {
  assert.equal(addDays('2026-03-28', 2), '2026-03-30');
  assert.equal(addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(daysBetween('2026-03-28', '2026-03-30'), 2);
  assert.equal(relativeDay('2026-06-09', '2026-06-10'), 'Yesterday');
});
test('weeks start on Monday', () => {
  assert.equal(weekStart('2026-12-25'), '2026-12-21');
  assert.equal(weekStart('2026-12-21'), '2026-12-21');
  assert.equal(weekStart('2026-12-27'), '2026-12-21');
  assert.equal(weekStart('2027-01-01'), '2026-12-28');
});
test('the month above the calendar changes with its 1st day', () => {
  const far = '2020-01-01';
  assert.deepEqual(weekMonth('2026-12-21', far), { y: 2026, m: 11 });
  assert.deepEqual(weekMonth('2026-12-28', far), { y: 2027, m: 0 }, 'the week with 1 January');
  assert.deepEqual(weekMonth('2026-06-01', far), { y: 2026, m: 5 }, 'the 1st on a Monday');
  assert.deepEqual(weekMonth('2026-05-25', far), { y: 2026, m: 4 }, 'ends on 31 May');
  assert.deepEqual(weekMonth('2026-12-28', '2026-12-30'), { y: 2026, m: 11 }, 'today is still in December');
  assert.deepEqual(weekMonth('2026-12-28', '2027-01-01'), { y: 2027, m: 0 }, 'today is 1 January');
});

test('size S does not match XS', () => {
  const list = [{ size: 'XS' }, { size: 'S' }].map((x, i) => ({ ...piece('a', x), id: `${i}`, createdAt: i, worn: 0, lastWorn: null }));
  assert.deepEqual(filterClothes(list, { ...noClothingFilter, sizes: ['S'] }).map((c) => c.size), ['S']);
});

test('outfits can be found by the clothes in them', async () => {
  const { repo } = await setup();
  const [a, b, c] = [await repo.saveClothing(piece('Shirt')), await repo.saveClothing(piece('Jeans')), await repo.saveClothing(piece('Coat', { status: 'wash' }))];
  await repo.saveOutfit(look('one', [a, b])); await repo.saveOutfit(look('two', [b, c]));
  const [outfits, clothes] = [await repo.outfits(), byId(await repo.clothes())];
  const find = (f: object) => filterOutfits(outfits, { ...noOutfitFilter, ...f }, clothes).map((o) => o.name).sort();
  assert.deepEqual(find({ clothingIds: [b] }), ['one', 'two']);
  assert.deepEqual(find({ clothingIds: [a, b] }), ['one']);
  assert.deepEqual(find({ clothingIds: [a, c] }), []);
  assert.deepEqual(find({ clothingIds: [a, c], match: 'any' }), ['one', 'two']);
  assert.deepEqual(find({ text: 'coat' }), ['two']);
  assert.deepEqual(find({ onlyAvailable: true }), ['one']);
});

test('wear counts ignore the future, removed entries and doubles on one day', async () => {
  const { repo, clock } = await setup();
  const shirt = await repo.saveClothing(piece('Shirt'));
  const [x, y] = [await repo.saveOutfit(look('x', [shirt])), await repo.saveOutfit(look('y', [shirt]))];
  await repo.addEntry('2026-06-01', x); await repo.addEntry('2026-06-10', x); await repo.addEntry('2026-06-10', y); await repo.addEntry('2026-06-11', x);
  assert.equal(await repo.addEntry('2026-06-10', x), (await repo.entries('2026-06-10', '2026-06-10'))[0].id);
  const get = async () => (await repo.clothes())[0];
  assert.deepEqual([(await get()).worn, (await get()).lastWorn], [2, '2026-06-10']);
  clock.day = '2026-06-11';
  assert.equal((await get()).worn, 3);
  await repo.removeEntry((await repo.entries('2026-06-01', '2026-06-01'))[0].id);
  assert.equal((await get()).worn, 2);
  assert.equal(sortItems(await repo.outfits(), 'most')[0].name, 'x');
});

test('moved items keep their own order, new ones come first', async () => {
  const { repo } = await setup();
  const names = async () => sortItems(await repo.clothes(), 'own').map((c) => c.name).join('');
  const ids: Record<string, string> = {};
  for (const n of 'abcd') ids[n] = await repo.saveClothing(piece(n));
  const move = async (id: string, target: string) => repo.setOrder('clothing', moveItem(sortItems(await repo.clothes(), 'own').map((c) => c.id), ids[id], ids[target]));
  assert.equal(await names(), 'dcba');
  await move('d', 'b');
  assert.equal(await names(), 'cbda');
  await move('a', 'c');
  assert.equal(await names(), 'acbd');
  await repo.saveClothing(piece('b'), ids.b);
  await repo.saveClothing(piece('e'));
  assert.equal(await names(), 'eacbd');
  await repo.deleteClothing(ids.c);
  await repo.restoreClothing(ids.c);
  assert.equal(await names(), 'eacbd');
  // Moving within a filtered list, where only a and d are visible.
  await move('a', 'd');
  assert.equal(await names(), 'ecbda');
});

test('an edited outfit is the same everywhere, a deleted one leaves the calendar, undo restores all', async () => {
  const { repo } = await setup();
  const shirt = await repo.saveClothing(piece('Shirt', { colors: ['Blue', 'White'], care: ['Iron'] }));
  const o = await repo.saveOutfit(look('old', [shirt], { styles: ['Casual'] }));
  await repo.addEntry('2026-06-09', o);
  await repo.saveOutfit(look('new', [shirt]), o);
  const [entry] = await repo.entries('2026-06-01', '2026-06-30');
  const now = byId(await repo.outfits()).get(entry.outfitId)!;
  assert.deepEqual([now.name, now.styles, now.worn], ['new', [], 1]);
  assert.deepEqual((await repo.clothes())[0].colors, ['Blue', 'White']);
  await repo.deleteClothing(shirt);
  assert.deepEqual((await repo.outfits())[0].clothingIds, []);
  await repo.restoreClothing(shirt);
  assert.deepEqual((await repo.outfits())[0].clothingIds, [shirt]);
  await repo.deleteOutfit(o);
  assert.equal((await repo.entries('2026-06-01', '2026-06-30')).length, 0);
  await repo.restoreOutfit(o);
  assert.equal((await repo.entries('2026-06-01', '2026-06-30')).length, 1);
});

test('a failed save changes nothing, reports the error, and later saves still work', async () => {
  const { repo } = await setup();
  await assert.rejects(repo.saveOutfit(look('broken', ['missing'])));
  assert.equal((await repo.outfits()).length, 0);
  await Promise.all([1, 2, 3, 4].map((i) => repo.saveClothing(piece(`p${i}`))));
  assert.equal((await repo.clothes()).length, 4);
});

test('running the database setup twice is harmless', async () => {
  const { repo } = await setup();
  await repo.saveClothing(piece('Shirt'));
  await repo.migrate();
  assert.equal((await repo.clothes()).length, 1);
});

const day = (x: Partial<DayWeather>): DayWeather => ({ date: '2026-06-10', code: 0, tMin: 5, tMax: 18, rain: 0, wind: 10, ...x });
test('weather switch', () => {
  assert.equal(temperatureTag(9.6), 'Cool');
  assert.equal(temperatureTag(-0.4), 'Cold');
  assert.equal(temperatureTag(-5), 'Freezing');
  assert.deepEqual(weatherTags(day({ code: 63, wind: 45 })), ['Rain', 'Wind']);
  const mild = { temperatures: ['Mild'], weathers: [] as string[] };
  assert.ok(matchesWeather(mild, day({})));
  assert.ok(!matchesWeather(mild, day({ tMax: 8 })));
  assert.ok(!matchesWeather({ ...mild, weathers: ['Rain'] }, day({})));
  assert.ok(matchesWeather({ ...mild, weathers: ['Rain', 'Cloudy'] }, day({ code: 61 })));
  assert.ok(!matchesWeather({ temperatures: [], weathers: [] }, day({})));
});

test('hex values are read in every usual form, and wrong ones refused', () => {
  assert.equal(parseHex(' #7B2D4B '), '#7b2d4b');
  assert.equal(parseHex('7b2d4b'), '#7b2d4b');
  assert.equal(parseHex('#abc'), '#aabbcc');
  for (const bad of ['', '#', '#12', '#12345', 'red', '#gggggg', '#7b2d4b00']) assert.equal(parseHex(bad), null, bad);
});

test('the colour picker returns the same colour it was given', () => {
  for (const c of ['#000000', '#ffffff', '#ff0000', '#00ff00', '#0000ff', '#7b2d4b', '#808080', '#123456', '#fedcba', '#eac53f']) assert.equal(hsvToHex(hexToHsv(c)), c);
});

test('colours are read from a picture at the right place, with every PNG filter', () => {
  const width = 7, height = 10;
  for (const channels of [3, 4] as const) {
    const px = (x: number, y: number, c: number) => (x < 0 || y < 0 ? 0 : c === 3 ? 255 : (x * 37 + y * 91 + c * 53) % 256);
    const raw: number[] = [];
    for (let y = 0; y < height; y++) {
      const f = y % 5;
      raw.push(f);
      for (let x = 0; x < width; x++) for (let c = 0; c < channels; c++) {
        const a = px(x - 1, y, c), b = px(x, y - 1, c), d = x && y ? px(x - 1, y - 1, c) : 0, p = a + b - d;
        const near = [a, b, d].reduce((best, v) => (Math.abs(p - v) < Math.abs(p - best) ? v : best), a);
        raw.push((px(x, y, c) - [0, a, b, (a + b) >> 1, near][f] + 512) % 256);
      }
    }
    const chunk = (type: string, body: Uint8Array) => { const size = Buffer.alloc(4); size.writeUInt32BE(body.length); return Buffer.concat([size, Buffer.from(type), body, Buffer.alloc(4)]); };
    const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head[8] = 8; head[9] = channels === 3 ? 2 : 6;
    const z = deflateSync(Buffer.from(raw));
    const image = decodePng(new Uint8Array(Buffer.concat([Buffer.alloc(8), chunk('IHDR', head), chunk('IDAT', z.subarray(0, 20)), chunk('IDAT', z.subarray(20)), chunk('IEND', Buffer.alloc(0))])));
    for (let y = 0; y < height; y++) for (let x = 0; x < width; x++) assert.deepEqual(pixelAt(image, (x + 0.5) / width, (y + 0.5) / height), [0, 1, 2].map((c) => px(x, y, c)));
    assert.deepEqual(pixelAt(image, 1, 1), [0, 1, 2].map((c) => px(width - 1, height - 1, c)));
  }
});

test('the clothes row puts chosen and recently searched clothes first and never hides a chosen one', () => {
  const items = ['a', 'b', 'c', 'd', 'e'].map((id) => ({ id }));
  const row = (first: string[], recent: string[], chosen: string[]) => recentFirst(items, first, recent, chosen, 3).map((c) => c.id).join('');
  assert.equal(row([], [], []), 'abc');
  assert.equal(row([], ['d', 'gone', 'b'], []), 'dba');
  assert.equal(row(['e'], ['d', 'e'], ['e']), 'eda');
  assert.equal(row([], ['d'], ['e', 'a']), 'edab');
});

test('a crop keeps its shape and never leaves the photo', () => {
  assert.deepEqual(fitIn(WHOLE, 0.5), { x: 0.25, y: 0, w: 0.5, h: 1 });
  assert.deepEqual(fitIn(WHOLE, 2), { x: 0, y: 0.25, w: 1, h: 0.5 });
  const start = { x: 0.3, y: 0.3, w: 0.4, h: 0.4 };
  const moved = dragCrop(start, { x: 0, y: 0 }, 5, -5, null);
  assert.ok(Math.abs(moved.x - 0.6) < 1e-9 && moved.y === 0 && moved.w === 0.4 && moved.h === 0.4);
  for (const shape of [null, 0.5, 1, 1.8]) for (const x of [-1, 0, 1]) for (const y of [-1, 0, 1]) for (const dx of [-2, -0.1, 0.1, 2]) for (const dy of [-2, -0.1, 0.1, 2]) {
    if (shape && (!x || !y) && (x || y)) continue;
    const from = shape ? fitIn(start, shape) : start;
    const r = dragCrop(from, { x, y } as Grip, dx, dy, shape);
    const what = JSON.stringify({ shape, x, y, dx, dy, r });
    assert.ok(r.x >= -1e-9 && r.y >= -1e-9 && r.x + r.w <= 1 + 1e-9 && r.y + r.h <= 1 + 1e-9 && r.w > 0.05 && r.h > 0.05, what);
    if (shape) assert.ok(Math.abs(r.w / r.h - shape) < 1e-6, what);
    // The side opposite the finger does not move.
    if (x === 1) assert.ok(Math.abs(r.x - from.x) < 1e-9, what);
    if (x === -1) assert.ok(Math.abs(r.x + r.w - from.x - from.w) < 1e-9, what);
  }
});
test('crop pixels stay inside the photo', () => {
  assert.deepEqual(toPixels(WHOLE, 3000, 4000), { originX: 0, originY: 0, width: 3000, height: 4000 });
  const p = toPixels({ x: 0.9999, y: 0.5, w: 0.1, h: 0.50001 }, 101, 33);
  assert.ok(p.originX + p.width <= 101 && p.originY + p.height <= 33 && p.width >= 1);
});

test('a snapshot brings back the whole wardrobe, and a bad one changes nothing', async () => {
  const a = await setup(), b = await setup();
  await a.repo.addPhoto('ph1', 3, 4);
  const shirt = await a.repo.saveClothing(piece('Shirt', { photoId: 'ph1', colors: ['Blue'], price: 12.5 }));
  const gone = await a.repo.saveClothing(piece('Gone'));
  const o = await a.repo.saveOutfit(look('Office', [shirt, gone], { styles: ['Formal'] }));
  await a.repo.deleteClothing(gone);
  await a.repo.setNote(await a.repo.addEntry('2026-06-09', o), 'rainy');
  await a.repo.saveWeather([{ date: '2026-06-09', code: 1, tMin: 1, tMax: 2, rain: 0, wind: 0 }, { date: '2026-06-12', code: 1, tMin: 1, tMax: 2, rain: 0, wind: 0 }]);
  await a.repo.setSetting('columns', '4');
  await a.repo.setSetting('cloud.last', 'phone a');
  await b.repo.saveClothing(piece('Old piece'));
  await b.repo.setSetting('cloud.owner', 'phone b');
  const snapshot = JSON.parse(JSON.stringify(await a.repo.snapshot()));
  assert.equal(snapshot.tables.day_weather.length, 1);

  const before = await b.repo.clothes();
  await assert.rejects(b.repo.restoreSnapshot({ ...snapshot, version: 999 }), /newer version/);
  await assert.rejects(b.repo.restoreSnapshot({ ...snapshot, tables: { ...snapshot.tables, clothing: [{ id: 'x' }] } }));
  assert.deepEqual(await b.repo.clothes(), before);

  await b.repo.restoreSnapshot(snapshot);
  assert.deepEqual(await b.repo.clothes(), await a.repo.clothes());
  assert.deepEqual(await b.repo.outfits(), await a.repo.outfits());
  assert.deepEqual(await b.repo.entries('2026-06-01', '2026-06-30'), await a.repo.entries('2026-06-01', '2026-06-30'));
  assert.deepEqual(await b.repo.settings(), { columns: '4', 'cloud.owner': 'phone b' });
  assert.deepEqual(JSON.parse(JSON.stringify(await b.repo.snapshot())).tables.clothing, snapshot.tables.clothing);
});

test('a changed photo keeps what it was made from, also in the backup', async () => {
  const { repo } = await setup();
  const made = { sourceId: 'whole', cutout: 'taps', plainId: 'plain', colours: '{"contrast":10}' };
  await repo.addPhoto('whole', 100, 200);
  await repo.addPhoto('plain', 60, 80);
  await repo.addPhoto('cut', 60, 80, made);
  await repo.addPhoto('unused', 1, 1);
  const id = await repo.saveClothing(piece('Coat', { photoId: 'cut' }));
  assert.deepEqual({ ...await repo.photoHistory('cut') }, made);

  const snapshot = JSON.parse(JSON.stringify(await repo.snapshot()));
  assert.deepEqual(photosIn(snapshot).sort(), ['cut', 'plain', 'whole']);
  assert.equal(countPhotos(snapshot), 1, 'hidden originals do not count');
  assert.equal(countPhotos(snapshot, id), 0);
  const phone = await setup();
  await phone.repo.restoreSnapshot(snapshot);
  // Replacing it once more must also work with photos that refer to each other.
  await phone.repo.restoreSnapshot(snapshot);
  assert.deepEqual({ ...await phone.repo.photoHistory('cut') }, made);

  // A backup from before this existed has no such columns.
  for (const p of snapshot.tables.photo) for (const k of ['source_id', 'cutout', 'plain_id', 'colours']) delete p[k];
  assert.deepEqual(photosIn({ ...snapshot, version: 1 }), ['cut']);
  await phone.repo.restoreSnapshot({ ...snapshot, version: 1 });
  assert.equal((await phone.repo.photoHistory('cut'))?.sourceId, null);
  assert.equal((await phone.repo.clothes())[0].id, id);
});

test('colour changes: nothing at 0, and tones never swap places', () => {
  const same = recipe(unchanged);
  assert.equal(same.length, 769);
  assert.equal(same[768], 1000);
  for (let i = 0; i < 768; i++) assert.equal(same[i], i % 256);
  const keys = Object.keys(ADJUSTMENTS) as Adjustment[];
  const extremes = [...keys.flatMap((k) => [-100, 100].map((v) => ({ ...unchanged, [k]: v }))), ...Array.from({ length: 128 }, (_, n) => Object.fromEntries(keys.map((k, i) => [k, (n >> i) & 1 ? 100 : -100])) as typeof unchanged)];
  for (const c of extremes) {
    const r = recipe(c);
    assert.ok(r.every((v) => Number.isInteger(v) && v >= 0) && r.slice(0, 768).every((v) => v <= 255));
    for (let i = 1; i < 768; i++) if (i % 256) assert.ok(r[i] >= r[i - 1], `${JSON.stringify(c)} at ${i}`);
  }
  assert.ok(recipe({ ...unchanged, brightness: 50 })[128] > 128);
  const warm = recipe({ ...unchanged, warmth: 50 });
  assert.ok(warm[128] > 128 && warm[512 + 128] < 128);
  const dark = recipe({ ...unchanged, shadows: 100 });
  assert.ok(dark[50] - 50 > 3 * (dark[210] - 210));
  const bright = recipe({ ...unchanged, highlights: -100 });
  assert.ok(210 - bright[210] > 3 * (50 - bright[50]) && bright[255] === 255);
});

test('saved colour changes survive damage', () => {
  for (const bad of [null, '', 'x', '[]', '5', '{"contrast":"a"}']) assert.ok(isUnchanged(parseColours(bad)));
  assert.deepEqual(parseColours('{"contrast":500,"warmth":-3,"other":1}'), { ...unchanged, contrast: 100, warmth: -3 });
});

test('the outfit canvas: usual places, changing clothes, dragging, resizing and turning', () => {
  const c = (id: string, category: string) => ({ id, category });
  const all = [c('shoes', 'Footwear'), c('shirt', 'Tops'), c('jeans', 'Trousers'), c('bag', 'Bags'), c('hat', 'My hats'), c('coat', 'Coats')];
  const auto = arrange(all);
  assert.deepEqual(auto.map((p) => p.id).sort(), all.map((x) => x.id).sort());
  const y = (id: string) => auto.find((p) => p.id === id)!.y;
  assert.ok(y('shirt') < y('jeans') && y('jeans') < y('shoes'));

  const mine = [{ id: 'jeans', x: 0.4, y: 0.6, w: 0.5, r: 10 }, { id: 'gone', x: 0.5, y: 0.5, w: 0.5, r: 0 }, { id: 'shirt', x: 0.5, y: 0.55, w: 0.5, r: 0 }];
  assert.deepEqual(fitLayout(mine, all.slice(1, 4)).map((p) => p.id), ['jeans', 'shirt', 'bag']);
  assert.deepEqual(fitLayout(mine, all.slice(1, 4))[0], mine[0]);

  const stage = { width: 200, height: 500 };
  assert.equal(pieceAt(mine, { x: 90, y: 280 }, stage)!.id, 'shirt', 'the last one lies on top');
  assert.equal(pieceAt(mine, { x: 5, y: 5 }, stage), null);
  const p = { id: 'a', x: 0.5, y: 0.5, w: 0.4, r: 0 };
  assert.deepEqual(dragPiece(p, [{ x: 10, y: 10 }], [{ x: 30, y: 60 }], stage), { ...p, x: 0.6, y: 0.6 });
  const big = dragPiece(p, [{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 50, y: -100 }, { x: 50, y: 100 }], stage);
  assert.ok(Math.abs(big.w - 0.8) < 1e-9 && Math.abs(big.r - 90) < 1e-9 && Math.abs(big.x - 0.5) < 1e-9);
  assert.equal(dragPiece(p, [{ x: 0, y: 0 }, { x: 100, y: 0 }], [{ x: 0, y: 0 }, { x: 100, y: 3 }], stage).r, 0, 'nearly upright');
  for (const bad of [null, '', '{', '{}', '[]', '[{"id":"a"}]', '[{"id":"a","x":null,"y":0,"w":1,"r":0}]']) assert.equal(parseLayout(bad), null);
});

test('an arrangement is saved, and the laundry can be emptied at once', async () => {
  const { repo } = await setup();
  const ids = [await repo.saveClothing(piece('a')), await repo.saveClothing(piece('b')), await repo.saveClothing(piece('c', { status: 'broken' }))];
  const layout = [{ id: ids[0], x: 0.5, y: 0.25, w: 0.8, r: -12.5 }];
  const o = await repo.saveOutfit(look('x', ids, { layout }));
  assert.deepEqual((await repo.outfits())[0].layout, layout);
  await repo.saveOutfit(look('x', ids), o);
  assert.equal((await repo.outfits())[0].layout, null);
  await repo.setStatuses(ids.slice(0, 2), 'wash');
  const status = async () => (await repo.clothes()).map((c) => c.name + c.status).sort();
  assert.deepEqual(await status(), ['awash', 'bwash', 'cbroken']);
  await repo.setStatuses((await repo.clothes()).filter((c) => c.status === 'wash').map((c) => c.id), 'available');
  assert.deepEqual(await status(), ['aavailable', 'bavailable', 'cbroken']);
  await repo.setStatuses([], 'wash');
});

test('a backup holds nothing of deleted items, and can still be restored', async () => {
  const { repo } = await setup();
  for (const p of ['old', 'cut', 'keep']) await repo.addPhoto(p, 1, 1, p === 'cut' ? { sourceId: 'old' } : {});
  const gone = await repo.saveClothing(piece('Secret', { photoId: 'cut' })), kept = await repo.saveClothing(piece('Kept', { photoId: 'keep' }));
  const a = await repo.saveOutfit(look('Both', [gone, kept])), b = await repo.saveOutfit(look('Gone too', [kept], { styles: ['Casual'] }));
  await repo.addEntry('2026-06-09', a);
  await repo.addEntry('2026-06-09', b);
  const full = withoutDeleted(await repo.snapshot());
  assert.equal(full.tables.photo.length, 3);
  await repo.deleteClothing(gone);
  await repo.deleteOutfit(b);
  const s = withoutDeleted(await repo.snapshot()), text = JSON.stringify(s);
  assert.ok(!text.includes('Secret') && !text.includes('Gone too') && !text.includes(gone) && !text.includes(b));
  assert.deepEqual(s.tables.photo.map((p) => p.id), ['keep']);
  const phone = await setup();
  await phone.repo.restoreSnapshot(JSON.parse(text));
  assert.deepEqual(await phone.repo.outfits(), await repo.outfits());
  assert.deepEqual(await phone.repo.clothes(), await repo.clothes());
});

test('the evening reminder asks only for what is missing', () => {
  const now = new Date(2026, 9, 24, 20, 30); // the clocks change on the next day
  const plan = (time: string, filled: string[], n = 3) => planReminders(time, new Set(filled), now, n).map((r) => [r.at.getDate(), r.at.getHours(), r.day, r.title.split(' ')[1]]);
  assert.deepEqual(plan('21:00', []), [[24, 21, '2026-10-24', 'did'], [25, 21, '2026-10-25', 'did'], [26, 21, '2026-10-26', 'did']]);
  assert.deepEqual(plan('20:00', []).map((r) => r[0]), [25, 26], 'too late for today');
  assert.deepEqual(plan('21:00', ['2026-10-24', '2026-10-26']), [[24, 21, '2026-10-25', 'will'], [25, 21, '2026-10-25', 'did'], [26, 21, '2026-10-27', 'will']]);
  assert.deepEqual(plan('21:00', ['2026-10-24', '2026-10-25'], 1), []);
  assert.deepEqual([plan('', []), plan('nonsense', []), plan('24:00', []), plan('7:5', [])], [[], [], [], []]);
  assert.deepEqual(plan('07:45', [], 2), [[25, 7, '2026-10-25', 'will']], 'in the morning it asks about the day ahead');
});

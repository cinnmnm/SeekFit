import { today as localToday, type Day } from '../lib/dates.ts';
import { parseLayout } from '../lib/canvas.ts';
import type { Clothing, ClothingInput, DayWeather, Entry, Outfit, OutfitInput } from '../lib/types.ts';

type Value = string | number | null;
/** The part of expo-sqlite used here. Tests supply the same methods on top of Node's SQLite. */
export type Db = {
  execAsync(sql: string): Promise<void>;
  runAsync(sql: string, params: Value[]): Promise<unknown>;
  getAllAsync<T>(sql: string, params: Value[]): Promise<T[]>;
  withTransactionAsync(work: () => Promise<void>): Promise<void>;
};

/** Parents first, so that rows can be put back in this order. */
const TABLES = ['photo', 'clothing', 'outfit', 'outfit_item', 'item_tag', 'entry', 'day_weather', 'setting'] as const;
/** The whole wardrobe without the photo files. */
export type Snapshot = { format: 1; version: number; tables: Record<(typeof TABLES)[number], Record<string, Value>[]> };

/** How a photo was made: the photo with its background and the work that removed it, the photo without colour changes and those changes. */
export type PhotoHistory = { sourceId: string | null; cutout: string | null; plainId: string | null; colours: string | null };

/** Append new steps at the end. Never edit a step that has been released. */
const MIGRATIONS = [
  `CREATE TABLE photo (id TEXT PRIMARY KEY, width INTEGER, height INTEGER, created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
   CREATE TABLE clothing (
     id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', category TEXT NOT NULL, size TEXT NOT NULL DEFAULT '', brand TEXT NOT NULL DEFAULT '',
     price REAL, purchase_date TEXT, notes TEXT NOT NULL DEFAULT '', status TEXT NOT NULL DEFAULT 'available',
     photo_id TEXT REFERENCES photo(id), created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, archived_at INTEGER, deleted_at INTEGER);
   CREATE TABLE outfit (
     id TEXT PRIMARY KEY, name TEXT NOT NULL DEFAULT '', notes TEXT NOT NULL DEFAULT '', photo_id TEXT REFERENCES photo(id),
     created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
   CREATE TABLE outfit_item (outfit_id TEXT NOT NULL REFERENCES outfit(id), clothing_id TEXT NOT NULL REFERENCES clothing(id), position INTEGER NOT NULL, PRIMARY KEY (outfit_id, clothing_id));
   CREATE TABLE item_tag (owner_id TEXT NOT NULL, kind TEXT NOT NULL, value TEXT NOT NULL, PRIMARY KEY (owner_id, kind, value));
   CREATE TABLE entry (
     id TEXT PRIMARY KEY, date TEXT NOT NULL, outfit_id TEXT NOT NULL REFERENCES outfit(id), note TEXT NOT NULL DEFAULT '',
     created_at INTEGER NOT NULL, updated_at INTEGER NOT NULL, deleted_at INTEGER);
   CREATE TABLE day_weather (date TEXT PRIMARY KEY, code INTEGER NOT NULL, t_min REAL NOT NULL, t_max REAL NOT NULL, rain REAL NOT NULL, wind REAL NOT NULL);
   CREATE TABLE setting (key TEXT PRIMARY KEY, value TEXT NOT NULL);
   CREATE INDEX entry_date ON entry(date);
   CREATE INDEX entry_outfit ON entry(outfit_id);
   CREATE INDEX outfit_item_clothing ON outfit_item(clothing_id);`,
  // The photo before its background was removed.
  `ALTER TABLE photo ADD COLUMN source_id TEXT REFERENCES photo(id);`,
  // The taps and strokes that removed it, and the place of an item in the gallery (none until something is moved).
  `ALTER TABLE photo ADD COLUMN cutout TEXT;
   ALTER TABLE clothing ADD COLUMN position INTEGER;
   ALTER TABLE outfit ADD COLUMN position INTEGER;`,
  // The same photo without its colour changes, and those changes.
  `ALTER TABLE photo ADD COLUMN plain_id TEXT REFERENCES photo(id);
   ALTER TABLE photo ADD COLUMN colours TEXT;`,
  // The arrangement on the outfit canvas.
  `ALTER TABLE outfit ADD COLUMN layout TEXT;`,
];

const CLOTHING_TAGS = { color: 'colors', material: 'materials', care: 'care', tag: 'tags' } as const;
const OUTFIT_TAGS = { style: 'styles', occasion: 'occasions', temperature: 'temperatures', weather: 'weathers', tag: 'tags' } as const;

const marks = (n: number) => Array(n).fill('?').join(',');

export const createRepo = (db: Db, newId: () => string, clock: { now: () => number; today: () => Day } = { now: Date.now, today: () => localToday() }) => {
  const all = <T,>(sql: string, ...p: Value[]) => db.getAllAsync<T>(sql, p);
  const run = (sql: string, ...p: Value[]) => db.runAsync(sql, p);

  /** Writes wait for each other, so two transactions can never overlap on one connection. */
  let queue: Promise<unknown> = Promise.resolve();
  const write = <T,>(work: () => Promise<T>): Promise<T> => {
    const job = queue.then(async () => {
      let result!: T;
      await db.withTransactionAsync(async () => { result = await work(); });
      return result;
    });
    queue = job.catch(() => {});
    return job;
  };

  const readTags = async () => {
    const map = new Map<string, Record<string, string[]>>();
    for (const r of await all<{ owner_id: string; kind: string; value: string }>('SELECT owner_id, kind, value FROM item_tag ORDER BY rowid')) {
      const o = map.get(r.owner_id) ?? {};
      (o[r.kind] ??= []).push(r.value);
      map.set(r.owner_id, o);
    }
    return map;
  };

  const writeTags = async (id: string, kinds: Record<string, string>, item: Record<string, unknown>) => {
    await run('DELETE FROM item_tag WHERE owner_id = ?', id);
    for (const [kind, field] of Object.entries(kinds))
      for (const value of new Set(item[field] as string[])) await run('INSERT INTO item_tag VALUES (?, ?, ?)', id, kind, value);
  };

  const pick = (kinds: Record<string, string>, tags: Record<string, string[]> = {}) =>
    Object.fromEntries(Object.entries(kinds).map(([kind, field]) => [field, tags[kind] ?? []]));

  const writeItems = async (outfitId: string, ids: string[]) => {
    await run('DELETE FROM outfit_item WHERE outfit_id = ?', outfitId);
    let i = 0;
    for (const id of new Set(ids)) await run('INSERT INTO outfit_item VALUES (?, ?, ?)', outfitId, id, i++);
  };

  const softDelete = (table: 'clothing' | 'outfit' | 'entry', ids: string[]) =>
    run(`UPDATE ${table} SET deleted_at = ?, updated_at = ? WHERE id IN (${marks(ids.length)})`, clock.now(), clock.now(), ...ids);

  return {
    async migrate() {
      await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
      const [{ user_version }] = await all<{ user_version: number }>('PRAGMA user_version');
      for (let v = user_version; v < MIGRATIONS.length; v++)
        await db.withTransactionAsync(async () => {
          await db.execAsync(MIGRATIONS[v]);
          await db.execAsync(`PRAGMA user_version = ${v + 1}`);
        });
    },

    async clothes(): Promise<Clothing[]> {
      const tags = await readTags();
      const rows = await all<any>(
        `SELECT c.*, COUNT(DISTINCT e.date) AS worn, MAX(e.date) AS last_worn FROM clothing c
         LEFT JOIN outfit_item i ON i.clothing_id = c.id
         LEFT JOIN entry e ON e.outfit_id = i.outfit_id AND e.deleted_at IS NULL AND e.date <= ?
         WHERE c.deleted_at IS NULL AND c.archived_at IS NULL GROUP BY c.id ORDER BY c.created_at DESC`, clock.today());
      return rows.map((r) => ({
        id: r.id, name: r.name, category: r.category, size: r.size, brand: r.brand, price: r.price, purchaseDate: r.purchase_date, notes: r.notes,
        status: r.status, photoId: r.photo_id, createdAt: r.created_at, position: r.position, worn: r.worn, lastWorn: r.last_worn, ...pick(CLOTHING_TAGS, tags.get(r.id)),
      }) as Clothing);
    },

    async outfits(): Promise<Outfit[]> {
      const tags = await readTags();
      const items = new Map<string, string[]>();
      for (const r of await all<{ outfit_id: string; clothing_id: string }>(
        `SELECT i.outfit_id, i.clothing_id FROM outfit_item i JOIN clothing c ON c.id = i.clothing_id
         WHERE c.deleted_at IS NULL AND c.archived_at IS NULL ORDER BY i.position`))
        items.set(r.outfit_id, [...(items.get(r.outfit_id) ?? []), r.clothing_id]);
      const rows = await all<any>(
        `SELECT o.*, COUNT(DISTINCT e.date) AS worn, MAX(e.date) AS last_worn FROM outfit o
         LEFT JOIN entry e ON e.outfit_id = o.id AND e.deleted_at IS NULL AND e.date <= ?
         WHERE o.deleted_at IS NULL GROUP BY o.id ORDER BY o.created_at DESC`, clock.today());
      return rows.map((r) => ({
        id: r.id, name: r.name, notes: r.notes, photoId: r.photo_id, createdAt: r.created_at, position: r.position, clothingIds: items.get(r.id) ?? [], layout: parseLayout(r.layout),
        worn: r.worn, lastWorn: r.last_worn, ...pick(OUTFIT_TAGS, tags.get(r.id)),
      }) as Outfit);
    },

    saveClothing: (c: ClothingInput, id?: string) => write(async () => {
      const t = clock.now();
      const key = id ?? newId();
      const v: Value[] = [c.name.trim(), c.category, c.size.trim(), c.brand.trim(), c.price, c.purchaseDate, c.notes.trim(), c.status, c.photoId, t];
      if (id) await run('UPDATE clothing SET name=?, category=?, size=?, brand=?, price=?, purchase_date=?, notes=?, status=?, photo_id=?, updated_at=? WHERE id=?', ...v, id);
      else await run('INSERT INTO clothing (name, category, size, brand, price, purchase_date, notes, status, photo_id, updated_at, id, created_at) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)', ...v, key, t);
      await writeTags(key, CLOTHING_TAGS, c);
      return key;
    }),

    saveOutfit: (o: OutfitInput, id?: string) => write(async () => {
      const t = clock.now();
      const key = id ?? newId();
      const v: Value[] = [o.name.trim(), o.notes.trim(), o.photoId, o.layout && JSON.stringify(o.layout), t];
      if (id) await run('UPDATE outfit SET name=?, notes=?, photo_id=?, layout=?, updated_at=? WHERE id=?', ...v, id);
      else await run('INSERT INTO outfit (name, notes, photo_id, layout, updated_at, id, created_at) VALUES (?,?,?,?,?,?,?)', ...v, key, t);
      await writeItems(key, o.clothingIds);
      await writeTags(key, OUTFIT_TAGS, o);
      return key;
    }),

    setStatuses: (ids: string[], status: Clothing['status']) => write(() => run(`UPDATE clothing SET status=?, updated_at=? WHERE id IN (${marks(ids.length)})`, status, clock.now(), ...ids)),

    /** Saves the order of the gallery. ids holds every item, first to last. */
    setOrder: (table: 'clothing' | 'outfit', ids: string[]) => write(async () => {
      for (const [i, id] of ids.entries()) await run(`UPDATE ${table} SET position=? WHERE id=? AND position IS NOT ?`, i, id, i);
    }),

    /** Links stay in place, so undo brings the piece back into its outfits. */
    deleteClothing: (id: string) => write(() => softDelete('clothing', [id])),
    restoreClothing: (id: string) => write(() => run('UPDATE clothing SET deleted_at=NULL, updated_at=? WHERE id=?', clock.now(), id)),
    deleteOutfit: (id: string) => write(() => softDelete('outfit', [id])),
    restoreOutfit: (id: string) => write(() => run('UPDATE outfit SET deleted_at=NULL, updated_at=? WHERE id=?', clock.now(), id)),

    entries: (from: Day, to: Day): Promise<Entry[]> =>
      all<Entry>(
        `SELECT e.id, e.date, e.outfit_id AS outfitId, e.note FROM entry e JOIN outfit o ON o.id = e.outfit_id
         WHERE e.deleted_at IS NULL AND o.deleted_at IS NULL AND e.date BETWEEN ? AND ? ORDER BY e.date, e.created_at, e.rowid`, from, to),

    addEntry: (date: Day, outfitId: string) => write(async () => {
      const same = await all<{ id: string }>('SELECT id FROM entry WHERE date=? AND outfit_id=? AND deleted_at IS NULL', date, outfitId);
      if (same.length) return same[0].id;
      const id = newId();
      await run('INSERT INTO entry (id, date, outfit_id, created_at, updated_at) VALUES (?,?,?,?,?)', id, date, outfitId, clock.now(), clock.now());
      return id;
    }),
    setNote: (id: string, note: string) => write(() => run('UPDATE entry SET note=?, updated_at=? WHERE id=?', note.trim(), clock.now(), id)),
    removeEntry: (id: string) => write(() => softDelete('entry', [id])),

    addPhoto: (id: string, width: number, height: number, { sourceId = null, cutout = null, plainId = null, colours = null }: Partial<PhotoHistory> = {}) => write(() =>
      run('INSERT INTO photo (id, width, height, source_id, cutout, plain_id, colours, created_at, updated_at) VALUES (?,?,?,?,?,?,?,?,?)', id, width, height, sourceId, cutout, plainId, colours, clock.now(), clock.now())),
    photoHistory: async (id: string): Promise<PhotoHistory | null> =>
      (await all<PhotoHistory>('SELECT source_id AS sourceId, cutout, plain_id AS plainId, colours FROM photo WHERE id=?', id))[0] ?? null,

    saveWeather: (days: DayWeather[]) => write(async () => {
      for (const d of days)
        await run(`INSERT INTO day_weather VALUES (?,?,?,?,?,?) ON CONFLICT(date) DO UPDATE SET
          code=excluded.code, t_min=excluded.t_min, t_max=excluded.t_max, rain=excluded.rain, wind=excluded.wind`, d.date, d.code, d.tMin, d.tMax, d.rain, d.wind);
    }),
    /** After changing city, earlier days keep the weather of the place you were in. */
    clearWeatherFrom: (day: Day) => write(() => run('DELETE FROM day_weather WHERE date >= ?', day)),
    weather: (from: Day, to: Day): Promise<DayWeather[]> =>
      all<DayWeather>('SELECT date, code, t_min AS tMin, t_max AS tMax, rain, wind FROM day_weather WHERE date BETWEEN ? AND ? ORDER BY date', from, to),

    /** Leaves out forecasts, which change by themselves, and what only concerns this phone. */
    snapshot: () => write(async (): Promise<Snapshot> => {
      const [{ user_version: version }] = await all<{ user_version: number }>('PRAGMA user_version');
      const tables = {} as Snapshot['tables'];
      for (const t of TABLES) tables[t] = await all<Record<string, Value>>(`SELECT * FROM ${t} ORDER BY rowid`);
      tables.day_weather = tables.day_weather.filter((r) => String(r.date) <= clock.today());
      tables.setting = tables.setting.filter((r) => !/^(cloud|phone)\./.test(String(r.key)));
      return { format: 1, version, tables };
    }),
    /** Replaces everything with a snapshot, or changes nothing if that fails. */
    restoreSnapshot: (s: Snapshot) => write(async () => {
      const [{ user_version }] = await all<{ user_version: number }>('PRAGMA user_version');
      if (s.format !== 1 || s.version > user_version) throw new Error('This backup was made by a newer version of SeekFit. Please update the app first.');
      for (const t of [...TABLES].reverse()) await run(`DELETE FROM ${t}${t === 'setting' ? " WHERE key NOT LIKE 'cloud.%' AND key NOT LIKE 'phone.%'" : ''}`);
      for (const t of TABLES) {
        const known = (await all<{ name: string }>(`PRAGMA table_info(${t})`)).map((c) => c.name);
        for (const row of s.tables[t] ?? []) {
          const keys = known.filter((k) => k in row);
          await run(`INSERT INTO ${t} (${keys.join(',')}) VALUES (${marks(keys.length)})`, ...keys.map((k) => row[k]));
        }
      }
    }),

    settings: async () => Object.fromEntries((await all<{ key: string; value: string }>('SELECT key, value FROM setting')).map((r) => [r.key, r.value])) as Record<string, string>,
    getSetting: async (key: string) => (await all<{ value: string }>('SELECT value FROM setting WHERE key=?', key))[0]?.value ?? null,
    setSetting: (key: string, value: string) => write(() => run('INSERT INTO setting VALUES (?,?) ON CONFLICT(key) DO UPDATE SET value=excluded.value', key, value)),
  };
};
export type Repo = ReturnType<typeof createRepo>;

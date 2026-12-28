import { gunzipSync, gzipSync, strFromU8, strToU8 } from 'fflate';
import type { Repo, Snapshot } from '../data/repo.ts';
import type { NewPhoto } from './photos.ts';

export type Session = { token: string; id: string; email: string };
export type BackupInfo = { id: string; created: string; clothes: number; outfits: number };
/** Photo files and uploads, which work differently on the phone and in the tests. */
export type Files = {
  has: (photo: string) => boolean;
  photoPart: (photo: string) => unknown;
  dataPart: (bytes: Uint8Array) => unknown;
  /** Saves a photo and its small version. */
  save: (url: string, photo: string) => Promise<void>;
};

/** The session is over: the account was opened on another phone, or its password was changed. */
export class SignedOut extends Error {}
export class Offline extends Error {}
/** The account has no room for the photos of an item. */
export class NoRoom extends Error {
  constructor(limit: number) { super(`Your account has room for ${limit} photos, and there is not enough left for this one. Nothing was saved.\n\nFor more room, contact Ania. Deleting items you no longer need also makes room.`); }
}

/** Settings with this prefix describe this phone's backup and are never part of one. */
export const LAST = 'cloud.last', OWNER = 'cloud.owner', LIMIT = 'cloud.limit';
/** Used until the server has said how many photos the account may keep. */
export const USUAL_LIMIT = 2000;
type Last = { owner: string; hash: string; id: string; at: string };

/** Backups sent by version 2.3.0 and older can be empty. A new mark makes every phone send its wardrobe once more. */
const FORMAT = '2:';

/** Only used to notice changes. */
const hash = (s: string) => {
  let a = 0xdeadbeef, b = 0x41c6ce57;
  for (let i = 0; i < s.length; i++) { const c = s.charCodeAt(i); a = Math.imul(a ^ c, 2654435761); b = Math.imul(b ^ c, 1597334677); }
  return `${s.length}-${(a >>> 0).toString(36)}-${(b >>> 0).toString(36)}`;
};

/** Photos of everything that has not been deleted, and their versions with the background and without colour changes. */
export const photosIn = (s: Snapshot) => {
  const sources = new Map(s.tables.photo.map((p) => [p.id, [p.source_id, p.plain_id]]));
  const used = [...s.tables.clothing, ...s.tables.outfit].filter((r) => r.photo_id && !r.deleted_at).map((r) => r.photo_id);
  return [...new Set([...used, ...used.flatMap((id) => sources.get(id) ?? []).filter(Boolean)].map(String))];
};

/** How many photos an account would hold after an item gets this photo. A cut-out or changed colours keep the earlier versions as well. */
export const photosWith = (s: Snapshot, itemId: string | undefined, { source, plain }: Pick<NewPhoto, 'source' | 'plain'>) => {
  const others = (rows: Snapshot['tables']['clothing']) => rows.filter((r) => r.id !== itemId);
  const ids = new Set(photosIn({ ...s, tables: { ...s.tables, clothing: others(s.tables.clothing), outfit: others(s.tables.outfit) } }));
  let fresh = 1;
  for (const r of [source, plain]) if (r) { if ('id' in r) ids.add(r.id); else fresh++; }
  return ids.size + fresh;
};

/** The wardrobe without anything that was deleted, so that it does not stay on the server. */
export const withoutDeleted = (s: Snapshot): Snapshot => {
  const t = s.tables, ids = (rows: Record<string, unknown>[]) => new Set(rows.map((r) => r.id));
  const clothing = t.clothing.filter((r) => !r.deleted_at), outfit = t.outfit.filter((r) => !r.deleted_at);
  const c = ids(clothing), o = ids(outfit), p = new Set<unknown>(photosIn(s));
  const known = (id: unknown) => (p.has(id) ? (id as string) : null);
  return { ...s, tables: {
    ...t, clothing, outfit,
    photo: t.photo.filter((r) => p.has(r.id)).map((r) => ({ ...r, source_id: known(r.source_id), plain_id: known(r.plain_id) })),
    outfit_item: t.outfit_item.filter((r) => c.has(r.clothing_id) && o.has(r.outfit_id)),
    item_tag: t.item_tag.filter((r) => c.has(r.owner_id) || o.has(r.owner_id)),
    entry: t.entry.filter((r) => !r.deleted_at && o.has(r.outfit_id)),
  } };
};

const live = (rows: Record<string, unknown>[]) => rows.filter((r) => !r.deleted_at).length;

export const createCloud = (base: string, files: Files) => {
  const call = async (method: string, path: string, body?: object | FormData | null, token?: string) => {
    let r: Response;
    const form = body instanceof FormData;
    // React Native itself would wait forever.
    const stop = new AbortController(), timer = setTimeout(() => stop.abort(), form ? 180_000 : 30_000);
    try {
      r = await fetch(base + path, { method, headers: { ...(token ? { Authorization: token } : {}), ...(body && !form ? { 'Content-Type': 'application/json' } : {}) }, body: form ? body : body ? JSON.stringify(body) : undefined, signal: stop.signal });
    } catch (cause) { throw new Offline('The backup server could not be reached. Please check your internet connection.', { cause }); } finally { clearTimeout(timer); }
    const json: any = await r.json().catch(() => null);
    if (r.ok) return json;
    if (r.status === 401) throw new SignedOut('You are signed out.');
    if (r.status === 429) throw new Error('Too many attempts. Please wait a minute and try again.');
    const field = json?.data && Object.entries<any>(json.data)[0];
    if (field?.[0] === 'email') throw new Error(field[1].code === 'validation_not_unique' ? 'There is already an account with this e-mail address.' : 'Please check the e-mail address.');
    if (field?.[0] === 'password') throw new Error('The password must have at least 8 characters.');
    if (field?.[0] === 'oldPassword') throw new Error('The current password is not correct.');
    throw new Error(json?.message || `The backup server answered with error ${r.status}.`);
  };

  /** Every photo the server has for this account, by the phone's own id. */
  const remotePhotos = async (s: Session) => {
    const map = new Map<string, { id: string; path: string }>();
    for (let page = 1; ; page++) {
      const r = await call('GET', `/api/collections/photos/records?perPage=500&page=${page}&sort=id&fields=id,key,file&skipTotal=1`, null, s.token);
      for (const p of r.items) map.set(p.key, { id: p.id, path: `/api/files/photos/${p.id}/${p.file}` });
      if (r.items.length < 500) return map;
    }
  };

  const signIn = async (email: string, password: string): Promise<Session> => {
    const r = await call('POST', '/api/collections/users/auth-with-password', { identity: email.trim(), password });
    return { token: r.token, id: r.record.id, email: r.record.email };
  };

  return {
    /** Checks the password and shows the last backup, without ending the session on another phone. */
    peek: async (email: string, password: string): Promise<BackupInfo | null> => (await call('POST', '/api/seekfit/peek', { email: email.trim(), password })).backup,
    /** Ends the session on every other phone. */
    signIn,
    signUp: async (email: string, password: string, invite: string) => {
      await call('POST', '/api/collections/users/records', { email: email.trim(), password, passwordConfirm: password, invite });
      return signIn(email, password);
    },
    changePassword: async (s: Session, oldPassword: string, password: string) => {
      await call('PATCH', `/api/collections/users/records/${s.id}`, { oldPassword, password, passwordConfirm: password }, s.token);
      return signIn(s.email, password);
    },
    deleteAccount: (s: Session) => call('DELETE', `/api/collections/users/records/${s.id}`, null, s.token),

    /** Sends whatever the server does not have yet. Only called for the account that this phone's wardrobe belongs to. */
    async backUp(s: Session, repo: Repo, onProgress: (photosLeft: number) => void = () => {}): Promise<string> {
      // Without a valid session the server would answer as if the account were empty.
      await call('POST', '/api/collections/users/auth-refresh', {}, s.token);
      // An older server does not know this address. The usual limit then stays.
      const room = await call('GET', '/api/seekfit/room', null, s.token).catch((e) => { if (e instanceof Offline || e instanceof SignedOut) throw e; return null; });
      if (room && String(room.limit) !== (await repo.getSetting(LIMIT))) await repo.setSetting(LIMIT, String(room.limit));
      const all = await repo.snapshot(), snapshot = withoutDeleted(all);
      const text = JSON.stringify(snapshot), now = FORMAT + hash(text);
      let last: Last | null = JSON.parse((await repo.getSetting(LAST)) ?? 'null');
      if (last?.hash !== now || last.owner !== s.id) {
        const f = new FormData();
        f.append('owner', s.id);
        f.append('clothes', String(live(snapshot.tables.clothing)));
        f.append('outfits', String(live(snapshot.tables.outfit)));
        f.append('file', files.dataPart(gzipSync(strToU8(text))) as Blob);
        const r = await call('POST', '/api/collections/backups/records', f, s.token);
        last = { owner: s.id, hash: now, id: r.id, at: r.created };
        await repo.setSetting(LAST, JSON.stringify(last));
      }
      const there = await remotePhotos(s);
      // Only photos this phone knows and no longer needs. Others may belong to a wardrobe that was replaced by choice. They go first, to make room for the new ones.
      const needed = new Set(photosIn(snapshot));
      for (const { id } of all.tables.photo) {
        const old = needed.has(String(id)) ? undefined : there.get(String(id));
        if (old) try { await call('DELETE', `/api/collections/photos/records/${old.id}`, null, s.token); } catch (e) { if (e instanceof Offline || e instanceof SignedOut) throw e; }
      }
      const todo = photosIn(snapshot).filter((p) => !there.has(p) && files.has(p));
      for (const [i, p] of todo.entries()) {
        onProgress(todo.length - i);
        const f = new FormData();
        f.append('owner', s.id);
        f.append('key', p);
        f.append('file', files.photoPart(p) as Blob);
        await call('POST', '/api/collections/photos/records', f, s.token);
      }
      onProgress(0);
      return last.at;
    },

    /** Replaces the wardrobe on this phone with the last backup. Nothing on the phone changes until everything has arrived. Returns how many photos the backup lacks. */
    async restore(s: Session, repo: Repo, onProgress: (done: number, all: number) => void = () => {}): Promise<number> {
      const b = (await call('GET', '/api/collections/backups/records?perPage=1&sort=-created,-@rowid', null, s.token)).items[0];
      if (!b) throw new Error('There is no backup in this account.');
      const link = async (path: string) => `${base}${path}?token=${(await call('POST', '/api/files/token', {}, s.token)).token}`;
      const file = await fetch(await link(`/api/files/backups/${b.id}/${b.file}`)).catch(() => { throw new Offline('The connection was lost. Nothing was changed on this phone.'); });
      if (!file.ok) throw new Error('The backup could not be downloaded. Nothing was changed on this phone.');
      const snapshot: Snapshot = JSON.parse(strFromU8(gunzipSync(new Uint8Array(await file.arrayBuffer()))));
      const there = await remotePhotos(s);
      const wanted = photosIn(snapshot), todo = wanted.filter((p) => there.has(p) && !files.has(p));
      for (const [i, p] of todo.entries()) { onProgress(i, todo.length); await files.save(await link(there.get(p)!.path), p); }
      onProgress(todo.length, todo.length);
      await repo.restoreSnapshot(snapshot);
      return wanted.filter((p) => !files.has(p)).length;
    },
  };
};
export type Cloud = ReturnType<typeof createCloud>;

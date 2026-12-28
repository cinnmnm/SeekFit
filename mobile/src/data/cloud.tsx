import { randomUUID } from 'expo-crypto';
import { File, Paths } from 'expo-file-system';
import * as SecureStore from 'expo-secure-store';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { AppState } from 'react-native';
import { createCloud, LAST, LIMIT, NoRoom, Offline, OWNER, photosIn, photosWith, SignedOut, USUAL_LIMIT, type Cloud, type Files, type Session } from '../lib/cloud.ts';
import { photoUri, savePhotoFrom, type NewPhoto } from '../lib/photos.ts';
import { useStore } from './store.tsx';

const SERVER = process.env.EXPO_PUBLIC_SERVER ?? 'https://seekfit.duckdns.org';
const KEY = 'session';

const files: Files = {
  has: (p) => new File(photoUri(p, 'full')).exists,
  photoPart: (p) => new File(photoUri(p, 'full')),
  dataPart: (bytes) => {
    const f = new File(Paths.cache, 'backup.json.gz');
    if (f.exists) f.delete();
    f.create();
    // write() would only finish after the upload has read the file, and an empty backup would be sent.
    f.writeSync(bytes);
    if (f.size !== bytes.length) throw new Error('The backup could not be prepared. Is there free space on this phone?');
    return f;
  },
  save: async (url, p) => {
    const f = new File(Paths.cache, `${randomUUID()}.webp`);
    try { await File.downloadFileAsync(url, f); } catch { throw new Offline('The connection was lost. Nothing was changed on this phone.'); }
    await savePhotoFrom(f.uri, p);
    f.delete();
  },
};

export type Status = { kind: 'idle' } | { kind: 'busy'; photosLeft: number } | { kind: 'waiting'; reason: string };
type Ctx = {
  cloud: Cloud; session: Session | null; status: Status;
  /** Set when this phone was signed out by the server. */
  ended: boolean;
  lastBackup: string | null;
  /** Starts backing up this phone's wardrobe to the account. */
  start: (s: Session) => Promise<void>;
  signOut: () => Promise<void>;
  backUpNow: () => Promise<void>;
};
const CloudCtx = createContext<Ctx | null>(null);
export const useCloud = () => useContext(CloudCtx)!;

export function CloudProvider({ children }: { children: ReactNode }) {
  const { repo, version, settings, change } = useStore();
  const cloud = useMemo(() => createCloud(SERVER, files), []);
  const [session, setSession] = useState<Session | null>(() => { try { return JSON.parse(SecureStore.getItem(KEY) ?? 'null'); } catch { return null; } });
  const [ended, setEnded] = useState(false);
  const [status, setStatus] = useState<Status>({ kind: 'idle' });
  const [doneAt, setDoneAt] = useState<string | null>(null);
  const current = useRef(session);
  const running = useRef<Promise<void> | null>(null);
  const again = useRef(false);

  const hold = useCallback(async (s: Session | null) => {
    current.current = s;
    if (s) await SecureStore.setItemAsync(KEY, JSON.stringify(s)); else await SecureStore.deleteItemAsync(KEY);
    setSession(s);
  }, []);

  /** One backup at a time. A change during a backup starts another one right after it. */
  const backUpNow = useCallback((): Promise<void> => {
    if (running.current) { again.current = true; return running.current; }
    const job = async () => {
      do {
        again.current = false;
        const s = current.current;
        if (!s || (await repo.getSetting(OWNER)) !== s.id) return;
        setStatus({ kind: 'busy', photosLeft: 0 });
        try {
          setDoneAt(await cloud.backUp(s, repo, (photosLeft) => setStatus({ kind: 'busy', photosLeft })));
          setStatus({ kind: 'idle' });
        } catch (e) {
          // A new sign-in on this phone also ends the older session. That is not a reason to sign out.
          if (e instanceof SignedOut && current.current === s) { await hold(null); setEnded(true); setStatus({ kind: 'idle' }); }
          else setStatus({ kind: 'waiting', reason: e instanceof Error ? e.message : String(e) });
        }
      } while (again.current);
    };
    running.current = job().finally(() => { running.current = null; });
    return running.current;
  }, [cloud, repo, hold]);

  // A few seconds after the last change, when the app comes back or is left, and every 5 minutes after a failure.
  useEffect(() => { const t = setTimeout(() => void backUpNow(), 5000); return () => clearTimeout(t); }, [version, session, backUpNow]);
  useEffect(() => { const sub = AppState.addEventListener('change', (s) => { if (s !== 'inactive') void backUpNow(); }); return () => sub.remove(); }, [backUpNow]);
  useEffect(() => {
    if (status.kind !== 'waiting') return;
    const t = setTimeout(() => void backUpNow(), 5 * 60_000);
    return () => clearTimeout(t);
  }, [status, backUpNow]);

  const start = useCallback(async (s: Session) => {
    await change((r) => r.setSetting(OWNER, s.id));
    setEnded(false);
    await hold(s);
    void backUpNow();
  }, [change, hold, backUpNow]);
  const signOut = useCallback(() => hold(null), [hold]);

  const saved = settings[LAST];
  const lastBackup = doneAt ?? ((saved && JSON.parse(saved)?.at) || null);
  return <CloudCtx.Provider value={{ cloud, session, status, ended, lastBackup, start, signOut, backUpNow }}>{children}</CloudCtx.Provider>;
}

/** Room for photos in the account. Without an account there is no limit. Null until it is known. */
export function usePhotoRoom() {
  const { session, status } = useCloud();
  const { repo, version } = useStore();
  const [room, setRoom] = useState<{ used: number; limit: number } | null>(null);
  const read = useCallback(async () => ({ all: await repo.snapshot(), limit: Number(await repo.getSetting(LIMIT)) || USUAL_LIMIT }), [repo]);
  useEffect(() => {
    let live = true;
    if (session) read().then(({ all, limit }) => { if (live) setRoom({ used: photosIn(all).length, limit }); }, () => {}); else setRoom(null);
    return () => { live = false; };
  }, [session, version, status, read]); // the status changes after a backup, which also asks for the limit
  /** Stops with NoRoom if this photo does not fit. An item that needs no more photos than before is always fine. */
  const check = useCallback(async (itemId: string | undefined, photo: NewPhoto) => {
    if (!session) return;
    const { all, limit } = await read(), after = photosWith(all, itemId, photo);
    if (after > limit && after > photosIn(all).length) throw new NoRoom(limit);
  }, [session, read]);
  return { room, check };
}

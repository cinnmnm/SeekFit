import { randomUUID } from 'expo-crypto';
import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, AppState } from 'react-native';
import { COLORS } from '../lib/catalog.ts';
import { NoRoom } from '../lib/cloud.ts';
import { today } from '../lib/dates.ts';
import { noClothingFilter, noOutfitFilter, type ClothingFilter, type OutfitFilter, type Sort } from '../lib/filters.ts';
import { refreshWeather } from '../lib/forecast.ts';
import type { Clothing, DayWeather, Entry, Outfit } from '../lib/types.ts';
import { createRepo, type Repo } from './repo.ts';

type Toast = { text: string; undo?: () => void };
type Store = {
  repo: Repo;
  clothes: Clothing[];
  settings: Record<string, string>;
  outfits: Outfit[];
  clothingById: Map<string, Clothing>;
  outfitById: Map<string, Outfit>;
  /** Grows after every change, for screens that read the calendar themselves. */
  version: number;
  /** Runs a change and refreshes every screen. A failure is always shown. Returns null if it failed. */
  change: <T>(work: (repo: Repo) => Promise<T>) => Promise<T | null>;
  toast: Toast | null;
  showToast: (t: Toast | null) => void;
  clothingFilter: ClothingFilter; setClothingFilter: (f: ClothingFilter) => void;
  outfitFilter: OutfitFilter; setOutfitFilter: (f: OutfitFilter) => void;
  sort: Sort; setSort: (s: Sort) => void;
};

const Ctx = createContext<Store | null>(null);
export const useStore = () => useContext(Ctx)!;

export const showError = (e: unknown) => Alert.alert(e instanceof NoRoom ? 'No room for more photos' : 'Something went wrong', e instanceof Error ? e.message : String(e));

export function StoreProvider({ children, onReady }: { children: ReactNode; onReady: () => void }) {
  const db = useSQLiteContext();
  const repo = useMemo(() => createRepo(db, randomUUID), [db]);
  const [data, setData] = useState<{ clothes: Clothing[]; outfits: Outfit[]; settings: Record<string, string> } | null>(null);
  const [version, setVersion] = useState(0);
  const [toast, setToast] = useState<Toast | null>(null);
  const [clothingFilter, setClothingFilter] = useState(noClothingFilter);
  const [outfitFilter, setOutfitFilter] = useState(noOutfitFilter);
  const [sort, setSort] = useState<Sort>('own');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const day = useRef(today());

  const reload = useCallback(async () => {
    setData({ clothes: await repo.clothes(), outfits: await repo.outfits(), settings: await repo.settings() });
    setVersion((v) => v + 1);
  }, [repo]);

  const change = useCallback(async <T,>(work: (r: Repo) => Promise<T>) => {
    try {
      const result = await work(repo);
      await reload();
      return result;
    } catch (e) {
      showError(e);
      return null;
    }
  }, [repo, reload]);

  const showToast = useCallback((t: Toast | null) => {
    clearTimeout(timer.current);
    setToast(t);
    if (t) timer.current = setTimeout(() => setToast(null), 6000);
  }, []);

  useEffect(() => {
    // Being offline is normal: the calendar then keeps the last known weather.
    const weather = () => refreshWeather(repo).then((fresh) => { if (fresh) setVersion((v) => v + 1); }, () => {});
    reload().then(() => { onReady(); void weather(); }, (e) => { onReady(); showError(e); });
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active') return;
      if (day.current !== today()) { day.current = today(); void reload(); }
      void weather();
    });
    return () => sub.remove();
  }, [repo, reload, onReady]);

  const maps = useMemo(() => ({
    clothingById: new Map(data?.clothes.map((c) => [c.id, c])),
    outfitById: new Map(data?.outfits.map((o) => [o.id, o])),
  }), [data]);

  if (!data) return null;
  return (
    <Ctx.Provider value={{ repo, ...data, ...maps, version, change, toast, showToast, clothingFilter, setClothingFilter, outfitFilter, setOutfitFilter, sort, setSort }}>
      {children}
    </Ctx.Provider>
  );
}

/** Calendar entries and weather for a period, kept current. */
export function useDays(from: string, to: string) {
  const { repo, version } = useStore();
  const [state, setState] = useState<{ key: string; entries: Map<string, Entry[]>; weather: Map<string, DayWeather> }>({ key: '', entries: new Map(), weather: new Map() });
  useEffect(() => {
    let live = true;
    Promise.all([repo.entries(from, to), repo.weather(from, to)]).then(([list, w]) => {
      if (!live) return;
      const entries = new Map<string, Entry[]>();
      for (const e of list) entries.set(e.date, [...(entries.get(e.date) ?? []), e]);
      setState({ key: from + to, entries, weather: new Map(w.map((x) => [x.date, x])) });
    }, showError);
    return () => { live = false; };
  }, [repo, version, from, to]);
  return { ...state, ready: state.key === from + to };
}

export function useSetting(key: string, fallback: string): [string, (v: string) => void] {
  const { settings, change } = useStore();
  return [settings[key] ?? fallback, (v) => void change((r) => r.setSetting(key, v))];
}

/** How many items a gallery shows in a row. Outfits follow the clothes until they get their own number. */
export function useColumns() {
  const [clothes, setClothes] = useSetting('columns', '3');
  const [outfits, setOutfits] = useSetting('outfitColumns', clothes);
  return { clothes, setClothes, outfits, setOutfits };
}

/** The built-in colours together with the person's own ones, as name and hex value. */
export function useColors() {
  const { settings, change } = useStore();
  const saved = settings.colors;
  const custom = useMemo<Record<string, string>>(() => JSON.parse(saved ?? '{}'), [saved]);
  const colors = useMemo(() => ({ ...COLORS, ...custom }), [custom]);
  const write = (next: Record<string, string>) => change((r) => r.setSetting('colors', JSON.stringify(next)).then(() => true));
  return {
    colors, custom,
    save: (name: string, hex: string) => write({ ...custom, [name]: hex }),
    /** Clothes keep the name of a removed colour. */
    remove: (name: string) => write(Object.fromEntries(Object.entries(custom).filter(([n]) => n !== name))),
  };
}

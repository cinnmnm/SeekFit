import { randomUUID } from 'expo-crypto';
import { useSQLiteContext } from 'expo-sqlite';
import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { Alert, AppState } from 'react-native';
import { today } from '../lib/dates.ts';
import { noClothingFilter, noOutfitFilter, type ClothingFilter, type OutfitFilter, type Sort } from '../lib/filters.ts';
import { refreshWeather } from '../lib/forecast.ts';
import type { Clothing, DayWeather, Entry, Outfit } from '../lib/types.ts';
import { createRepo, type Repo } from './repo.ts';

type Toast = { text: string; undo?: () => void };
type Store = {
  repo: Repo;
  clothes: Clothing[];
  outfits: Outfit[];
  clothingById: Map<string, Clothing>;
  outfitById: Map<string, Outfit>;
  /** Grows after every change, for screens that read the calendar or settings themselves. */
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

export const showError = (e: unknown) => Alert.alert('Something went wrong', e instanceof Error ? e.message : String(e));

export function StoreProvider({ children, onReady }: { children: ReactNode; onReady: () => void }) {
  const db = useSQLiteContext();
  const repo = useMemo(() => createRepo(db, randomUUID), [db]);
  const [data, setData] = useState<{ clothes: Clothing[]; outfits: Outfit[] } | null>(null);
  const [version, setVersion] = useState(0);
  const [toast, setToast] = useState<Toast | null>(null);
  const [clothingFilter, setClothingFilter] = useState(noClothingFilter);
  const [outfitFilter, setOutfitFilter] = useState(noOutfitFilter);
  const [sort, setSort] = useState<Sort>('newest');
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const day = useRef(today());

  const reload = useCallback(async () => {
    const [clothes, outfits] = [await repo.clothes(), await repo.outfits()];
    setData({ clothes, outfits });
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
  const { repo, version, change } = useStore();
  const [value, setValue] = useState(fallback);
  useEffect(() => { void repo.getSetting(key).then((v) => setValue(v ?? fallback)); }, [repo, key, fallback, version]);
  return [value, (v) => { setValue(v); void change((r) => r.setSetting(key, v)); }];
}

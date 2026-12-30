import { useMemo } from 'react';
import { useColors, useStore } from '../data/store.tsx';
import { CATEGORIES, STATUSES } from '../lib/catalog.ts';
import { noClothingFilter, type ClothingFilter, type Sort } from '../lib/filters.ts';
import { Button, Chips, Field, Sheet } from './kit.tsx';

const SORTS: Record<Sort, string> = { own: 'My order', newest: 'Newest', most: 'Most worn', least: 'Least worn', recent: 'Last worn' };
export const used = (base: string[], values: string[]) => [...base.filter((b) => values.includes(b)), ...new Set(values.filter((v) => v && !base.includes(v)))];

export const SortField = () => {
  const { sort, setSort } = useStore();
  return <Field label="Sort by"><Chips single options={Object.values(SORTS)} value={[SORTS[sort]]} onChange={([v]) => setSort((Object.keys(SORTS) as Sort[]).find((k) => SORTS[k] === v) ?? 'own')} /></Field>;
};

/** Filters the wardrobe, or the list given by control. */
export function ClothingFilterSheet({ open, onClose, found, control }: { open: boolean; onClose: () => void; found: number; control?: { filter: ClothingFilter; set: (f: ClothingFilter) => void } }) {
  const { clothes, clothingFilter, setClothingFilter } = useStore();
  const { filter: f, set } = control ?? { filter: clothingFilter, set: setClothingFilter };
  const { colors } = useColors();
  const o = useMemo(() => ({
    categories: used(CATEGORIES, clothes.map((c) => c.category)), colors: used(Object.keys(colors), clothes.flatMap((c) => c.colors)),
    materials: used([], clothes.flatMap((c) => c.materials)), sizes: used(['XS', 'S', 'M', 'L', 'XL', 'XXL'], clothes.map((c) => c.size)), tags: used([], clothes.flatMap((c) => c.tags)),
  }), [clothes, colors]);
  const label = (v: string) => STATUSES.find((s) => s.value === v)!.label;
  return (
    <Sheet open={open} onClose={onClose} title="Filter clothes" footer={<><Button kind="plain" label="Clear" onPress={() => set({ ...noClothingFilter, text: f.text })} /><Button style={{ flex: 1 }} label={`Show ${found}`} onPress={onClose} /></>}>
      <SortField />
      {!!o.categories.length && <Field label="Category"><Chips options={o.categories} value={f.categories} onChange={(categories) => set({ ...f, categories })} /></Field>}
      {!!o.colors.length && <Field label="Colour"><Chips options={o.colors} dots={colors} value={f.colors} onChange={(colors) => set({ ...f, colors })} /></Field>}
      {!!o.sizes.length && <Field label="Size"><Chips options={o.sizes} value={f.sizes} onChange={(sizes) => set({ ...f, sizes })} /></Field>}
      {!!o.materials.length && <Field label="Material"><Chips options={o.materials} value={f.materials} onChange={(materials) => set({ ...f, materials })} /></Field>}
      <Field label="Status"><Chips options={STATUSES.map((s) => s.label)} value={f.statuses.map(label)} onChange={(v) => set({ ...f, statuses: STATUSES.filter((s) => v.includes(s.label)).map((s) => s.value) })} /></Field>
      {!!o.tags.length && <Field label="Your tags"><Chips options={o.tags} value={f.tags} onChange={(tags) => set({ ...f, tags })} /></Field>}
    </Sheet>
  );
}

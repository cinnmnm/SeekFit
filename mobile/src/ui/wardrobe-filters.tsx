import { useMemo } from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { useColors, useStore } from '../data/store.tsx';
import { CATEGORIES, OCCASIONS, STATUSES, STYLES, TEMPERATURES, WEATHERS } from '../lib/catalog.ts';
import { noClothingFilter, noOutfitFilter, type Sort } from '../lib/filters.ts';
import { Button, C, Chips, Field, Icon, Photo, Sheet, toggle, Txt } from './kit.tsx';

const SORTS: Record<Sort, string> = { newest: 'Newest', most: 'Most worn', least: 'Least worn', recent: 'Last worn' };
const used = (base: string[], values: string[]) => [...base.filter((b) => values.includes(b)), ...new Set(values.filter((v) => v && !base.includes(v)))];
export const TEMP_HINTS = Object.fromEntries(TEMPERATURES.map((t) => [t.label, t.hint]));

const SortField = () => {
  const { sort, setSort } = useStore();
  return <Field label="Sort by"><Chips single options={Object.values(SORTS)} value={[SORTS[sort]]} onChange={([v]) => v && setSort((Object.keys(SORTS) as Sort[]).find((k) => SORTS[k] === v)!)} /></Field>;
};

export function ClothingFilterSheet({ open, onClose, found }: { open: boolean; onClose: () => void; found: number }) {
  const { clothes, clothingFilter: f, setClothingFilter: set } = useStore();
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

export function OutfitFilterSheet({ open, onClose, found }: { open: boolean; onClose: () => void; found: number }) {
  const { clothes, outfits, outfitFilter: f, setOutfitFilter: set } = useStore();
  const inOutfits = useMemo(() => { const ids = new Set(outfits.flatMap((o) => o.clothingIds)); return clothes.filter((c) => ids.has(c.id)); }, [clothes, outfits]);
  const own = (k: 'styles' | 'occasions' | 'tags', base: string[]) => used(base, outfits.flatMap((o) => o[k]));
  return (
    <Sheet open={open} onClose={onClose} title="Filter outfits" footer={<><Button kind="plain" label="Clear" onPress={() => set({ ...noOutfitFilter, text: f.text })} /><Button style={{ flex: 1 }} label={`Show ${found}`} onPress={onClose} /></>}>
      {!!inOutfits.length && (
        <Field label="Contains these clothes">
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }} style={{ marginHorizontal: -20, paddingHorizontal: 20 }}>
            {inOutfits.map((c) => {
              const on = f.clothingIds.includes(c.id);
              return (
                <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={c.name || c.category} accessibilityState={{ selected: on }} onPress={() => set({ ...f, clothingIds: toggle(f.clothingIds, c.id) })}>
                  <Photo id={c.photoId} style={{ width: 76, height: 101, borderRadius: 12, borderWidth: on ? 3 : 0, borderColor: C.accent }} />
                  {on && <View style={{ position: 'absolute', top: 6, right: 6 }}><Icon name="check-circle" size={20} color={C.accent} /></View>}
                </Pressable>
              );
            })}
          </ScrollView>
          {f.clothingIds.length > 1 && <Chips single options={['All of them', 'Any of them']} value={[f.match === 'all' ? 'All of them' : 'Any of them']} onChange={([v]) => v && set({ ...f, match: v === 'All of them' ? 'all' : 'any' })} />}
        </Field>
      )}
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Txt w={600} style={{ flex: 1 }}>Only with available clothes</Txt>
        <Switch value={f.onlyAvailable} onValueChange={(onlyAvailable) => set({ ...f, onlyAvailable })} trackColor={{ true: C.accent, false: C.line }} thumbColor="#fff" />
      </View>
      <SortField />
      <Field label="Style"><Chips options={own('styles', STYLES)} value={f.styles} onChange={(styles) => set({ ...f, styles })} /></Field>
      <Field label="Occasion"><Chips options={own('occasions', OCCASIONS)} value={f.occasions} onChange={(occasions) => set({ ...f, occasions })} /></Field>
      <Field label="Temperature"><Chips options={TEMPERATURES.map((t) => t.label)} hints={TEMP_HINTS} value={f.temperatures} onChange={(temperatures) => set({ ...f, temperatures })} /></Field>
      <Field label="Weather"><Chips options={WEATHERS} value={f.weathers} onChange={(weathers) => set({ ...f, weathers })} /></Field>
      {!!own('tags', []).length && <Field label="Your tags"><Chips options={own('tags', [])} value={f.tags} onChange={(tags) => set({ ...f, tags })} /></Field>}
    </Sheet>
  );
}

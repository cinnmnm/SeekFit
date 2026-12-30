import { useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { useSetting, useStore } from '../data/store.tsx';
import { OCCASIONS, STYLES, TEMPERATURES, WEATHERS } from '../lib/catalog.ts';
import { noOutfitFilter, recentFirst } from '../lib/filters.ts';
import { ClothesPicker } from './clothes-picker.tsx';
import { SortField, used } from './clothing-filter.tsx';
import { Button, C, Chips, Field, Icon, Photo, Sheet, toggle, Txt } from './kit.tsx';

export const TEMP_HINTS = Object.fromEntries(TEMPERATURES.map((t) => [t.label, t.hint]));

export function OutfitFilterSheet({ open, onClose, found }: { open: boolean; onClose: () => void; found: number }) {
  const { clothes, outfits, outfitFilter: f, setOutfitFilter: set, change } = useStore();
  const [saved] = useSetting('searchedClothes', '[]');
  const [browsing, setBrowsing] = useState(false);
  const inOutfits = useMemo(() => { const ids = new Set(outfits.flatMap((o) => o.clothingIds)); return clothes.filter((c) => ids.has(c.id)); }, [clothes, outfits]);
  const recent = useMemo<string[]>(() => JSON.parse(saved), [saved]);
  // The order is only worked out when the panel opens or after the full search, so nothing moves under the finger.
  const start = useRef<string[]>([]);
  const wasOpen = useRef(false);
  if (open && !wasOpen.current) start.current = f.clothingIds;
  wasOpen.current = open;
  const row = recentFirst(inOutfits, start.current, recent, f.clothingIds, 15);
  const close = () => {
    const next = [...new Set([...f.clothingIds, ...recent])].slice(0, 15);
    if (f.clothingIds.length && next.join() !== recent.join()) void change((r) => r.setSetting('searchedClothes', JSON.stringify(next)));
    onClose();
  };
  const own = (k: 'styles' | 'occasions' | 'tags', base: string[]) => used(base, outfits.flatMap((o) => o[k]));
  return (
    <Sheet open={open} onClose={close} title="Filter outfits" footer={<><Button kind="plain" label="Clear" onPress={() => set({ ...noOutfitFilter, text: f.text })} /><Button style={{ flex: 1 }} label={`Show ${found}`} onPress={close} /></>}>
      {!!inOutfits.length && (
        <View style={{ gap: 9 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
            <Txt w={600}>Contains these clothes</Txt>
            <Pressable accessibilityRole="button" hitSlop={14} onPress={() => setBrowsing(true)}><Txt w={600} color={C.accent}>See all {inOutfits.length}</Txt></Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }} style={{ marginHorizontal: -20 }}>
            {row.map((c) => {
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
          <ClothesPicker open={browsing} title="Outfits with these clothes" items={inOutfits} value={f.clothingIds} onClose={() => setBrowsing(false)} onDone={(clothingIds) => { start.current = clothingIds; set({ ...f, clothingIds }); }} />
        </View>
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

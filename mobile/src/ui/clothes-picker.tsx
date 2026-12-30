import { useMemo, useState } from 'react';
import { FlatList, KeyboardAvoidingView, Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { useStore } from '../data/store.tsx';
import { countFilters, filterClothes, noClothingFilter, sortItems } from '../lib/filters.ts';
import type { Clothing } from '../lib/types.ts';
import { ClothingFilterSheet } from './clothing-filter.tsx';
import { Button, C, Chip, Empty, Header, Icon, IconButton, Input, Photo, RATIO, toggle, Txt, useBottomInset } from './kit.tsx';

type Props = { open: boolean; value: string[]; onClose: () => void; onDone: (ids: string[]) => void; title?: string; /** All clothes when left out. */ items?: Clothing[] };

export const ClothesPicker = (p: Props) => (
  <Modal visible={p.open} animationType="slide" onRequestClose={p.onClose} statusBarTranslucent navigationBarTranslucent>
    <SafeAreaProvider>{p.open && <Picker {...p} />}</SafeAreaProvider>
  </Modal>
);

function Picker({ value, onClose, onDone, title = 'Choose clothes', items }: Props) {
  const { clothes: all, clothingById, sort } = useStore();
  const clothes = items ?? all;
  const bottom = useBottomInset();
  const [ids, setIds] = useState(value);
  const [filter, setFilter] = useState(noClothingFilter);
  const [filterOpen, setFilterOpen] = useState(false);
  const only = (categories: string[]) => setFilter({ ...filter, categories });
  const categories = useMemo(() => [...new Set(clothes.map((c) => c.category))].sort(), [clothes]);
  const shown = useMemo(() => sortItems(filterClothes(clothes, filter), sort), [clothes, filter, sort]);
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title={title} onBack={onClose} right={<IconButton name="filter-outline" label="Filter and sort clothes" badge={countFilters(filter)} onPress={() => setFilterOpen(true)} />} />
      <View style={{ paddingHorizontal: 16, gap: 10, paddingBottom: 10 }}>
        <Input value={filter.text} onChangeText={(text) => setFilter({ ...filter, text })} placeholder="Search by name, colour, tag…" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          <Chip label="All" on={!filter.categories.length} onPress={() => only([])} />
          {categories.map((c) => <Chip key={c} label={c} on={filter.categories.includes(c)} onPress={() => only(filter.categories.includes(c) ? [] : [c])} />)}
        </ScrollView>
      </View>
      <FlatList data={shown} numColumns={3} keyExtractor={(c) => c.id} extraData={ids} keyboardShouldPersistTaps="handled" style={{ flex: 1 }}
        ListEmptyComponent={<Empty icon="hanger" title={clothes.length ? 'Nothing found' : 'No clothes yet'} text={clothes.length ? 'Try another word or category.' : 'Add clothes to your wardrobe first.'} />}
        renderItem={({ item: c }) => {
          const on = ids.includes(c.id);
          return (
            <Pressable accessibilityRole="checkbox" accessibilityLabel={c.name || c.category} accessibilityState={{ checked: on }} onPress={() => setIds((now) => toggle(now, c.id))} style={{ width: '33.333%', padding: 1.5 }}>
              <Photo id={c.photoId} style={{ width: '100%', aspectRatio: RATIO, opacity: on ? 0.75 : 1 }} />
              {on && <View style={{ position: 'absolute', inset: 1.5, borderWidth: 3, borderColor: C.accent, alignItems: 'flex-end', padding: 5 }}><Icon name="check-circle" color={C.accent} /></View>}
            </Pressable>
          );
        }} />
      <View style={{ borderTopWidth: 1, borderTopColor: C.line, padding: 12, paddingBottom: bottom + 12, gap: 10 }}>
        {!!ids.length && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
            {ids.map((id) => clothingById.get(id)).filter((c) => !!c).map((c) => (
              <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={`Remove ${c.name || c.category}`} onPress={() => setIds((now) => toggle(now, c.id))}><Photo id={c.photoId} style={{ width: 48, height: 64, borderRadius: 9 }} /></Pressable>
            ))}
          </ScrollView>
        )}
        <Button label={ids.length ? `Use ${ids.length} ${ids.length === 1 ? 'piece' : 'pieces'}` : 'Done'} onPress={() => { onDone(ids); onClose(); }} />
      </View>
      <ClothingFilterSheet open={filterOpen} onClose={() => setFilterOpen(false)} found={shown.length} control={{ filter, set: setFilter }} />
    </KeyboardAvoidingView>
  );
}

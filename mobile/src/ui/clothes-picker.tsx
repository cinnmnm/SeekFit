import { useMemo, useState } from 'react';
import { FlatList, Modal, Pressable, ScrollView, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../data/store.tsx';
import { filterClothes, noClothingFilter } from '../lib/filters.ts';
import { Button, C, Chip, Empty, Header, Icon, Input, Photo, RATIO, toggle, Txt } from './kit.tsx';

type Props = { open: boolean; value: string[]; onClose: () => void; onDone: (ids: string[]) => void };

export const ClothesPicker = (p: Props) => (
  <Modal visible={p.open} animationType="slide" onRequestClose={p.onClose} statusBarTranslucent navigationBarTranslucent>
    <SafeAreaProvider>{p.open && <Picker {...p} />}</SafeAreaProvider>
  </Modal>
);

function Picker({ value, onClose, onDone }: Props) {
  const { clothes, clothingById } = useStore();
  const { bottom } = useSafeAreaInsets();
  const [ids, setIds] = useState(value);
  const [text, setText] = useState('');
  const [category, setCategory] = useState<string | null>(null);
  const categories = useMemo(() => [...new Set(clothes.map((c) => c.category))].sort(), [clothes]);
  const shown = useMemo(() => filterClothes(clothes, { ...noClothingFilter, text, categories: category ? [category] : [] }), [clothes, text, category]);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Choose clothes" onBack={onClose} />
      <View style={{ paddingHorizontal: 16, gap: 10, paddingBottom: 10 }}>
        <Input value={text} onChangeText={setText} placeholder="Search by name, colour, tag…" />
        <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled" style={{ marginHorizontal: -16 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 16 }}>
          <Chip label="All" on={!category} onPress={() => setCategory(null)} />
          {categories.map((c) => <Chip key={c} label={c} on={category === c} onPress={() => setCategory(category === c ? null : c)} />)}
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
    </View>
  );
}

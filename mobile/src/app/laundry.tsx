import { router } from 'expo-router';
import { FlatList, View } from 'react-native';
import { useColumns, useStore } from '../data/store.tsx';
import { sortItems } from '../lib/filters.ts';
import { Button, C, Empty, Header, useBottomInset } from '../ui/kit.tsx';
import { ClothingTile, GAP } from '../ui/tiles.tsx';

/** Everything in the laundry, and one button for when it is done. */
export default function Laundry() {
  const { clothes, change, showToast } = useStore();
  const bottom = useBottomInset();
  const n = Number(useColumns().clothes);
  const dirty = sortItems(clothes.filter((c) => c.status === 'wash'), 'own');
  const clean = async () => {
    const ids = dirty.map((c) => c.id);
    if ((await change((r) => r.setStatuses(ids, 'available').then(() => true))) === null) return;
    router.back();
    showToast({ text: ids.length === 1 ? '1 item is available again' : `${ids.length} items are available again`, undo: () => void change((r) => r.setStatuses(ids, 'wash')) });
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Laundry" onBack={router.back} />
      <FlatList key={n} data={dirty} numColumns={n} keyExtractor={(x) => x.id} style={{ flex: 1 }}
        ListEmptyComponent={<Empty icon="washing-machine" title="Nothing in the laundry" text="Set the status of a piece to Laundry, or use Mark for laundry on a calendar day." />}
        renderItem={({ item }) => <View style={{ width: `${100 / n}%`, padding: GAP / 2 }}><ClothingTile item={item} /></View>} />
      {!!dirty.length && <View style={{ padding: 14, paddingBottom: bottom + 14, borderTopWidth: 1, borderTopColor: C.line }}><Button icon="check" label="Everything is clean" onPress={clean} /></View>}
    </View>
  );
}

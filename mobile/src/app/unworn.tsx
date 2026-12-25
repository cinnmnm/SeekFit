import { router, useLocalSearchParams } from 'expo-router';
import { useRef, useState, type ReactElement } from 'react';
import { FlatList, Pressable, View } from 'react-native';
import PagerView from 'react-native-pager-view';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useColumns, useStore } from '../data/store.tsx';
import { sortItems } from '../lib/filters.ts';
import { C, Empty, Header, Txt } from '../ui/kit.tsx';
import { ClothingTile, GAP, OutfitTile } from '../ui/tiles.tsx';

function Grid<T extends { id: string }>({ data, columns: n, render, empty }: { data: T[]; columns: number; render: (x: T) => ReactElement; empty: ReactElement }) {
  const { bottom } = useSafeAreaInsets();
  return (
    <FlatList key={n} data={data} numColumns={n} keyExtractor={(x) => x.id} initialNumToRender={15} windowSize={7} ListEmptyComponent={empty}
      contentContainerStyle={{ paddingBottom: bottom + 20 }}
      renderItem={({ item }) => <View style={{ width: `${100 / n}%`, padding: GAP / 2 }}>{render(item)}</View>} />
  );
}

/** Everything that has never been worn, in the same tiles as the wardrobe. */
export default function Unworn() {
  const { clothes, outfits } = useStore();
  const columns = useColumns();
  const { tab: first } = useLocalSearchParams<{ tab?: string }>();
  const start = first === 'outfits' ? 1 : 0;
  const [tab, setTab] = useState(start);
  const pager = useRef<PagerView>(null);
  const pieces = sortItems(clothes.filter((c) => !c.worn), 'newest');
  const looks = sortItems(outfits.filter((o) => !o.worn), 'newest');
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Not worn yet" onBack={router.back} />
      <View style={{ flexDirection: 'row', borderBottomWidth: 1, borderBottomColor: C.line }}>
        {[`Clothes  ${pieces.length}`, `Outfits  ${looks.length}`].map((t, i) => (
          <Pressable key={i} accessibilityRole="tab" accessibilityState={{ selected: tab === i }} onPress={() => pager.current?.setPage(i)}
            style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', borderBottomWidth: 2, borderBottomColor: tab === i ? C.ink : 'transparent' }}>
            <Txt w={600} color={tab === i ? C.ink : C.soft}>{t}</Txt>
          </Pressable>
        ))}
      </View>
      <PagerView ref={pager} style={{ flex: 1 }} initialPage={start} onPageSelected={(e) => setTab(e.nativeEvent.position)}>
        <View key="clothes" collapsable={false}>
          <Grid columns={Number(columns.clothes)} data={pieces} render={(c) => <ClothingTile item={c} />} empty={<Empty icon="hanger" title={clothes.length ? 'All worn' : 'No clothes yet'} text={clothes.length ? 'You have worn every piece at least once.' : 'Clothes you add appear here until you wear them.'} />} />
        </View>
        <View key="outfits" collapsable={false}>
          <Grid columns={Number(columns.outfits)} data={looks} render={(o) => <OutfitTile item={o} />} empty={<Empty icon="tshirt-crew-outline" title={outfits.length ? 'All worn' : 'No outfits yet'} text={outfits.length ? 'You have worn every outfit at least once.' : 'Outfits you make appear here until you wear them.'} />} />
        </View>
      </PagerView>
    </View>
  );
}

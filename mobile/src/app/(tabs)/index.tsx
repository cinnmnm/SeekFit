import { router } from 'expo-router';
import { useCallback, useMemo, useRef, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View, type LayoutChangeEvent } from 'react-native';
import PagerView from 'react-native-pager-view';
import Animated, { interpolate, runOnJS, useAnimatedRef, useAnimatedScrollHandler, useAnimatedStyle, useSharedValue, type SharedValue } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useSetting, useStore } from '../../data/store.tsx';
import { today } from '../../lib/dates.ts';
import { statusLabel } from '../../lib/catalog.ts';
import { countFilters, filterClothes, filterOutfits, sortItems } from '../../lib/filters.ts';
import type { Clothing, Outfit } from '../../lib/types.ts';
import { Button, C, Cover, Empty, Icon, IconButton, Photo, RATIO, Sheet, Title, Txt } from '../../ui/kit.tsx';
import { photoQueue, pickPhotos } from '../../ui/pick-photo.ts';
import { ClothingFilterSheet } from '../../ui/clothing-filter.tsx';
import { OutfitFilterSheet } from '../../ui/wardrobe-filters.tsx';

/*
 * Like an Instagram profile: the header scrolls away, the Clothes | Outfits bar stays, and each list keeps its own place.
 * Both lists start below the header. The header follows whichever list is on screen, and when a scroll ends
 * the hidden list is moved just enough to agree with it, so nothing jumps when you swipe.
 */
const HEADER = 168;
const BAR = 50;
const GAP = 3;

type ListProps<T> = {
  data: T[]; index: number; page: SharedValue<number>; header: SharedValue<number>; own: SharedValue<number>;
  listRef: any; columns: number; top: number; height: number; onSettle: (index: number) => void;
  render: (item: T) => React.ReactElement; empty: React.ReactElement;
};

function Grid<T extends { id: string }>({ data, index, page, header, own, listRef, columns, top, height, onSettle, render, empty }: ListProps<T>) {
  const onScroll = useAnimatedScrollHandler({
    onScroll: (e) => {
      own.value = e.contentOffset.y;
      if (Math.round(page.value) === index) header.value = Math.min(Math.max(e.contentOffset.y, 0), HEADER);
    },
    onEndDrag: () => { runOnJS(onSettle)(index); },
    onMomentumEnd: () => { runOnJS(onSettle)(index); },
  });
  return (
    <Animated.FlatList
      ref={listRef} key={columns} data={data} numColumns={columns} keyExtractor={(x: T) => x.id} onScroll={onScroll} scrollEventThrottle={16}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" showsVerticalScrollIndicator={false}
      renderItem={({ item }: { item: T }) => <View style={{ width: `${100 / columns}%`, padding: GAP / 2 }}>{render(item)}</View>}
      ListEmptyComponent={empty}
      contentContainerStyle={{ paddingTop: top + HEADER + BAR, paddingBottom: 96, minHeight: height + HEADER }}
      initialNumToRender={15} windowSize={7}
    />
  );
}

const Stat = ({ n, label }: { n: number; label: string }) => (
  <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 5 }}><Txt w={600} size={17}>{n}</Txt><Txt color={C.soft}>{label}</Txt></View>
);

export default function Wardrobe() {
  const { clothes, outfits, clothingById, clothingFilter, setClothingFilter, outfitFilter, setOutfitFilter, sort } = useStore();
  const { top } = useSafeAreaInsets();
  const [columns] = useSetting('columns', '3');
  const [tab, setTab] = useState(0);
  const [height, setHeight] = useState(0);
  const [filterOpen, setFilterOpen] = useState(false);
  const [addOpen, setAddOpen] = useState(false);

  const pager = useRef<PagerView>(null);
  const page = useSharedValue(0);
  const header = useSharedValue(0);
  const y0 = useSharedValue(0), y1 = useSharedValue(0);
  const list0 = useAnimatedRef<any>(), list1 = useAnimatedRef<any>();

  const shownClothes = useMemo(() => sortItems(filterClothes(clothes, clothingFilter), sort), [clothes, clothingFilter, sort]);
  const shownOutfits = useMemo(() => sortItems(filterOutfits(outfits, outfitFilter, clothingById), sort), [outfits, outfitFilter, clothingById, sort]);

  const settle = useCallback((index: number) => {
    const other = index === 0 ? { ref: list1, y: y1 } : { ref: list0, y: y0 };
    const h = header.value;
    const target = h < HEADER ? h : Math.max(other.y.value, HEADER);
    if (Math.abs(target - other.y.value) > 1) other.ref.current?.scrollToOffset({ offset: target, animated: false });
  }, [header, list0, list1, y0, y1]);

  const headerStyle = useAnimatedStyle(() => ({ transform: [{ translateY: -header.value }] }));
  const fade = useAnimatedStyle(() => ({ opacity: interpolate(header.value, [0, HEADER * 0.7], [1, 0], 'clamp') }));
  const line = useAnimatedStyle(() => ({ left: `${page.value * 50}%` }));

  const isClothes = tab === 0;
  const text = isClothes ? clothingFilter.text : outfitFilter.text;
  const setText = (t: string) => (isClothes ? setClothingFilter({ ...clothingFilter, text: t }) : setOutfitFilter({ ...outfitFilter, text: t }));
  const cols = Number(columns);

  const add = async (from: 'camera' | 'gallery') => {
    setAddOpen(false);
    const uris = await pickPhotos(from, true);
    if (!uris.length) return;
    photoQueue.uris = uris;
    photoQueue.total = uris.length;
    router.push('/clothing/edit');
  };
  const wear = () => { setAddOpen(false); router.push({ pathname: '/pick', params: { date: today() } }); };

  const nothing = (all: number, what: string) => all
    ? <Empty icon="magnify" title="Nothing found" text={`No ${what} match your search and filters.`} />
    : what === 'clothes'
      ? <Empty icon="hanger" title="Start your wardrobe" text="Add a few photos of your clothes. You can choose many at once." action={<Button icon="plus" label="Add clothes" onPress={() => setAddOpen(true)} />} />
      : <Empty icon="tshirt-crew-outline" title="No outfits yet" text="Combine clothes from your wardrobe into an outfit." action={<Button icon="plus" label="New outfit" onPress={() => router.push('/outfit/edit')} />} />;

  const shared = { page, header, columns: cols, top, height, onSettle: settle };
  return (
    <View style={{ flex: 1, overflow: 'hidden' }} onLayout={(e: LayoutChangeEvent) => setHeight(e.nativeEvent.layout.height)}>
      <PagerView ref={pager} style={{ flex: 1 }} initialPage={0} onPageScroll={(e) => { page.value = e.nativeEvent.position + e.nativeEvent.offset; }}
        onPageSelected={(e) => setTab(e.nativeEvent.position)}>
        <View key="clothes" collapsable={false}>
          <Grid<Clothing> {...shared} index={0} own={y0} listRef={list0} data={shownClothes} empty={nothing(clothes.length, 'clothes')} render={(c) => (
            <Pressable accessibilityRole="button" accessibilityLabel={c.name || c.category} onPress={() => router.push(`/clothing/${c.id}`)}>
              <Photo id={c.photoId} style={S.tile} />
              {c.status !== 'available' && <View style={S.flag}><Txt size={11} w={600} color="#fff">{statusLabel(c.status)}</Txt></View>}
            </Pressable>
          )} />
        </View>
        <View key="outfits" collapsable={false}>
          <Grid<Outfit> {...shared} index={1} own={y1} listRef={list1} data={shownOutfits} empty={nothing(outfits.length, 'outfits')} render={(o) => (
            <Pressable accessibilityRole="button" accessibilityLabel={o.name || 'Outfit'} onPress={() => router.push(`/outfit/${o.id}`)}><Cover outfit={o} style={S.tile} /></Pressable>
          )} />
        </View>
      </PagerView>

      <Animated.View style={[S.header, { paddingTop: top }, headerStyle]}>
        <Animated.View style={[{ height: HEADER, paddingHorizontal: 18, justifyContent: 'center', gap: 12 }, fade]}>
          <Title size={32}>Wardrobe</Title>
          <View style={{ flexDirection: 'row', gap: 20 }}>
            <Stat n={clothes.length} label="clothes" /><Stat n={outfits.length} label={outfits.length === 1 ? 'outfit' : 'outfits'} /><Stat n={clothes.filter((c) => !c.worn).length} label="not worn yet" />
          </View>
          <View style={S.search}>
            <Icon name="magnify" size={20} color={C.soft} />
            <TextInput value={text} onChangeText={setText} placeholder={isClothes ? 'Search clothes' : 'Search outfits'} placeholderTextColor={C.soft} style={S.searchInput} returnKeyType="search" />
            {!!text && <IconButton name="close" label="Clear search" onPress={() => setText('')} />}
          </View>
        </Animated.View>
        <View style={S.bar}>
          {['Clothes', 'Outfits'].map((t, i) => (
            <Pressable key={t} accessibilityRole="tab" accessibilityState={{ selected: tab === i }} onPress={() => pager.current?.setPage(i)} style={S.tab}><Txt w={600} color={tab === i ? C.ink : C.soft}>{t}</Txt></Pressable>
          ))}
          <IconButton name="filter-outline" label="Filter and sort" badge={countFilters(isClothes ? clothingFilter : outfitFilter)} onPress={() => setFilterOpen(true)} />
          <View style={S.track}><Animated.View style={[S.line, line]} /></View>
        </View>
      </Animated.View>
      <View style={[S.status, { height: top }]} />

      <Pressable accessibilityRole="button" accessibilityLabel="Add" onPress={() => setAddOpen(true)} style={({ pressed }) => [S.fab, pressed && { opacity: 0.8 }]}><Icon name="plus" size={28} color="#fff" /></Pressable>

      <ClothingFilterSheet open={filterOpen && isClothes} onClose={() => setFilterOpen(false)} found={shownClothes.length} />
      <OutfitFilterSheet open={filterOpen && !isClothes} onClose={() => setFilterOpen(false)} found={shownOutfits.length} />
      <Sheet open={addOpen} onClose={() => setAddOpen(false)} title="Add">
        <View style={{ gap: 10 }}>
          <Button kind="plain" icon="image-multiple-outline" label="Clothes from your photos" onPress={() => add('gallery')} />
          <Button kind="plain" icon="camera-outline" label="Clothes with the camera" onPress={() => add('camera')} />
          <Button kind="plain" icon="tshirt-crew-outline" label="New outfit" onPress={() => { setAddOpen(false); router.push('/outfit/edit'); }} />
          <Button kind="plain" icon="calendar-check-outline" label="What I am wearing today" onPress={wear} />
        </View>
      </Sheet>
    </View>
  );
}

const S = StyleSheet.create({
  tile: { width: '100%', aspectRatio: RATIO },
  flag: { position: 'absolute', left: 6, bottom: 6, backgroundColor: '#172226d9', borderRadius: 9, paddingHorizontal: 7, paddingVertical: 1 },
  header: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: C.bg },
  status: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: C.bg },
  search: { height: 44, borderRadius: 22, backgroundColor: '#E9E6E0', flexDirection: 'row', alignItems: 'center', paddingLeft: 14, gap: 8 },
  searchInput: { flex: 1, height: 44, paddingVertical: 0, fontFamily: 'Inter_400Regular', fontSize: 16, color: C.ink },
  bar: { height: BAR, flexDirection: 'row', alignItems: 'center', paddingRight: 6, borderBottomWidth: 1, borderBottomColor: C.line, backgroundColor: C.bg },
  tab: { flex: 1, height: BAR, alignItems: 'center', justifyContent: 'center' },
  track: { position: 'absolute', left: 0, right: 50, bottom: -1, height: 2 },
  line: { position: 'absolute', width: '50%', height: 2, backgroundColor: C.ink },
  fab: { position: 'absolute', right: 18, bottom: 18, width: 58, height: 58, borderRadius: 29, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', elevation: 5 },
});

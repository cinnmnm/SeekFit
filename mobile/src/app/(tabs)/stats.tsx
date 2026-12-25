import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../../data/store.tsx';
import { addDays, today } from '../../lib/dates.ts';
import type { Clothing } from '../../lib/types.ts';
import { C, Empty, Photo, Title, Txt } from '../../ui/kit.tsx';

const Row = ({ title, items, note, onAll }: { title: string; items: Clothing[]; note: (c: Clothing) => string; onAll?: () => void }) => !items.length ? null : (
  <View style={{ gap: 12 }}>
    <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18 }}>
      <Title size={21} style={{ flex: 1 }}>{title}</Title>
      {onAll && <Pressable accessibilityRole="button" hitSlop={14} onPress={onAll}><Txt w={600} color={C.accent}>See all</Txt></Pressable>}
    </View>
    <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 10, paddingHorizontal: 18 }}>
      {items.slice(0, 12).map((c) => (
        <Pressable key={c.id} accessibilityRole="button" accessibilityLabel={c.name || c.category} onPress={() => router.push(`/clothing/${c.id}`)} style={{ width: 112, gap: 4 }}>
          <Photo id={c.photoId} style={{ width: 112, height: 149, borderRadius: 14 }} />
          <Txt size={13} w={500} numberOfLines={1}>{c.name || c.category}</Txt><Txt size={12} color={C.soft}>{note(c)}</Txt>
        </Pressable>
      ))}
    </ScrollView>
  </View>
);

export default function Stats() {
  const { top } = useSafeAreaInsets();
  const { clothes } = useStore();
  const old = addDays(today(), -183);
  const worn = clothes.filter((c) => c.worn).sort((a, b) => b.worn - a.worn);
  const never = clothes.filter((c) => !c.worn);
  const long = clothes.filter((c) => c.lastWorn && c.lastWorn < old);
  const cost = (c: Clothing) => c.price! / Math.max(1, c.worn);
  const priced = clothes.filter((c) => c.price && c.worn).sort((a, b) => cost(a) - cost(b));
  const times = (c: Clothing) => (c.worn === 1 ? 'Worn once' : `Worn ${c.worn} times`);
  return (
    <ScrollView contentContainerStyle={{ paddingTop: top + 14, paddingBottom: 40, gap: 28 }}>
      <Title size={32} style={{ paddingHorizontal: 18 }}>Stats</Title>
      {!clothes.length ? <Empty icon="chart-bar" title="Nothing to count yet" text="Add clothes and mark the days you wear them. Your statistics appear here." /> : (
        <>
          <View style={{ paddingHorizontal: 18, gap: 10 }}>
            <Txt size={17}><Txt size={17} w={600}>{worn.length} of {clothes.length}</Txt> clothes worn so far</Txt>
            <View style={{ height: 12, borderRadius: 6, backgroundColor: C.line, overflow: 'hidden' }}><View style={{ height: 12, width: `${(worn.length / clothes.length) * 100}%`, backgroundColor: C.accent }} /></View>
          </View>
          <Row title="Most worn" items={worn} note={times} />
          <Row title="Best cost per wear" items={priced} note={(c) => `${cost(c).toFixed(2)} each time`} />
          <Row title="Not worn for 6 months" items={long} note={times} />
          <Row title="Not worn yet" items={never} note={(c) => c.category} onAll={() => router.push('/unworn')} />
        </>
      )}
    </ScrollView>
  );
}

import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { useColors, useStore } from '../../data/store.tsx';
import { STATUSES, statusLabel } from '../../lib/catalog.ts';
import { relativeDay, shortDay } from '../../lib/dates.ts';
import { CareList } from '../../ui/care.tsx';
import { C, Chip, Chips, Cover, Empty, Field, Header, IconButton, OUTFIT_RATIO, Photo, RATIO, Title, Txt } from '../../ui/kit.tsx';

export const Fact = ({ value, label }: { value: string; label: string }) => (
  <View style={{ flex: 1, gap: 2 }}><Title size={21}>{value}</Title><Txt size={13} color={C.soft}>{label}</Txt></View>
);

export default function ClothingPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { clothingById, outfits, change, showToast } = useStore();
  const { colors } = useColors();
  const c = clothingById.get(id);
  if (!c) return <><Header title="" onBack={router.back} /><Empty icon="hanger" title="Not found" text="This piece has been deleted." /></>;
  const inOutfits = outfits.filter((o) => o.clothingIds.includes(id));
  const remove = async () => {
    if ((await change((r) => r.deleteClothing(id).then(() => true))) === null) return;
    router.back();
    showToast({ text: `${c.name || c.category} deleted`, undo: () => void change((r) => r.restoreClothing(id)) });
  };
  const details = [c.size && `Size ${c.size}`, c.brand, c.price != null && `Bought for ${c.price}`, c.purchaseDate && shortDay(c.purchaseDate)].filter(Boolean).join('  ·  ');
  return (
    <>
      <Header title="" onBack={router.back} right={<><IconButton name="pencil-outline" label="Edit" onPress={() => router.push({ pathname: '/clothing/edit', params: { id } })} /><IconButton name="trash-can-outline" label="Delete" onPress={remove} /></>} />
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        <Photo id={c.photoId} size="full" style={{ width: '100%', aspectRatio: RATIO }} />
        <View style={{ padding: 20, gap: 26 }}>
          <View style={{ gap: 5 }}><Title>{c.name || c.category}</Title><Txt color={C.soft}>{[c.name && c.category, details].filter(Boolean).join('  ·  ')}</Txt></View>
          <View style={{ flexDirection: 'row', gap: 12 }}>
            <Fact value={String(c.worn)} label={c.worn === 1 ? 'time worn' : 'times worn'} />
            <Fact value={c.lastWorn ? relativeDay(c.lastWorn) : 'Never'} label="last worn" />
            {c.price != null && <Fact value={(c.price / Math.max(1, c.worn)).toFixed(2)} label="cost per wear" />}
          </View>
          <Field label="Status"><Chips single options={STATUSES.map((s) => s.label)} value={[statusLabel(c.status)]} onChange={([v]) => { const s = STATUSES.find((x) => x.label === v); if (s) void change((r) => r.setStatuses([id], s.value)); }} /></Field>
          {!![...c.colors, ...c.materials, ...c.tags].length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{c.colors.map((x) => <Chip key={x} label={x} dot={colors[x]} />)}{[...c.materials, ...c.tags].map((x) => <Chip key={x} label={x} />)}</View>}
          {!!c.notes && <Txt>{c.notes}</Txt>}
          {!!c.care.length && <Field label="Care"><CareList value={c.care} /></Field>}
          <Field label={inOutfits.length ? `In ${inOutfits.length} ${inOutfits.length === 1 ? 'outfit' : 'outfits'}` : 'Not in any outfit yet'}>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ gap: 8, paddingHorizontal: 20 }}>
              {inOutfits.map((o) => <Pressable key={o.id} accessibilityRole="button" accessibilityLabel={o.name || 'Outfit'} onPress={() => router.push(`/outfit/${o.id}`)}><Cover tall outfit={o} style={{ width: 84, aspectRatio: OUTFIT_RATIO, borderRadius: 14 }} /></Pressable>)}
            </ScrollView>
          </Field>
        </View>
      </ScrollView>
    </>
  );
}

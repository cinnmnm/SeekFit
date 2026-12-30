import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { useStore } from '../../data/store.tsx';
import { statusLabel } from '../../lib/catalog.ts';
import { relativeDay, today } from '../../lib/dates.ts';
import { Button, C, Chip, Cover, Empty, Field, Header, IconButton, Photo, RATIO, Title, Txt } from '../../ui/kit.tsx';
import { Fact } from '../clothing/[id].tsx';

export default function OutfitPage() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { outfitById, clothingById, change, showToast } = useStore();
  const o = outfitById.get(id);
  if (!o) return <><Header title="" onBack={router.back} /><Empty icon="tshirt-crew-outline" title="Not found" text="This outfit has been deleted." /></>;
  const remove = async () => {
    if ((await change((r) => r.deleteOutfit(id).then(() => true))) === null) return;
    router.back();
    showToast({ text: 'Outfit deleted', undo: () => void change((r) => r.restoreOutfit(id)) });
  };
  const wear = async () => {
    const entry = await change((r) => r.addEntry(today(), id));
    if (entry) showToast({ text: 'Added to today', undo: () => void change((r) => r.removeEntry(entry)) });
  };
  const tags = [...o.styles, ...o.occasions, ...o.temperatures, ...o.weathers, ...o.tags];
  return (
    <>
      <Header title="" onBack={router.back} right={<>
        <IconButton name="content-copy" label="Duplicate" onPress={() => router.push({ pathname: '/outfit/edit', params: { copy: id } })} />
        <IconButton name="pencil-outline" label="Edit" onPress={() => router.push({ pathname: '/outfit/edit', params: { id } })} />
        <IconButton name="trash-can-outline" label="Delete" onPress={remove} />
      </>} />
      <ScrollView contentContainerStyle={{ paddingBottom: 60 }}>
        <Cover outfit={o} size="full" style={{ width: '100%', aspectRatio: RATIO }} />
        <View style={{ padding: 20, gap: 26 }}>
          <Title>{o.name || 'Outfit'}</Title>
          <View style={{ flexDirection: 'row', gap: 12 }}><Fact value={String(o.worn)} label={o.worn === 1 ? 'time worn' : 'times worn'} /><Fact value={o.lastWorn ? relativeDay(o.lastWorn) : 'Never'} label="last worn" /></View>
          <Button icon="calendar-check-outline" label="Wearing it today" onPress={wear} disabled={o.lastWorn === today()} />
          <Field label="Clothes in this outfit">
            {o.clothingIds.length ? o.clothingIds.map((c) => clothingById.get(c)!).filter(Boolean).map((c) => (
              <Pressable key={c.id} accessibilityRole="button" onPress={() => router.push(`/clothing/${c.id}`)} style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <Photo id={c.photoId} style={{ width: 57, height: 76, borderRadius: 12 }} />
                <View style={{ flex: 1 }}><Txt w={600}>{c.name || c.category}</Txt>{c.status !== 'available' ? <Txt size={13} color={C.accent}>{statusLabel(c.status)}</Txt> : !!c.name && <Txt size={13} color={C.soft}>{c.category}</Txt>}</View>
              </Pressable>
            )) : <Txt color={C.soft}>None yet. Edit the outfit to add them.</Txt>}
          </Field>
          {!!tags.length && <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{tags.map((t, i) => <Chip key={i} label={t} />)}</View>}
          {!!o.notes && <Txt>{o.notes}</Txt>}
        </View>
      </ScrollView>
    </>
  );
}

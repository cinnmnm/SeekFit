import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../../data/store.tsx';
import { OCCASIONS, STYLES, TEMPERATURES, WEATHERS } from '../../lib/catalog.ts';
import { importPhoto } from '../../lib/photos.ts';
import type { OutfitInput } from '../../lib/types.ts';
import { ClothesPicker } from '../../ui/clothes-picker.tsx';
import { Button, C, Chips, Cover, Field, Header, Icon, Input, Photo, RATIO, Sheet, Txt } from '../../ui/kit.tsx';
import { pickPhotos } from '../../ui/pick-photo.ts';
import { TEMP_HINTS } from '../../ui/wardrobe-filters.tsx';

const blank: OutfitInput = { name: '', notes: '', photoId: null, clothingIds: [], styles: [], occasions: [], temperatures: [], weathers: [], tags: [] };

export default function EditOutfit() {
  const { id, copy, date } = useLocalSearchParams<{ id?: string; copy?: string; date?: string }>();
  const { outfitById, clothingById, outfits, change } = useStore();
  const insets = useSafeAreaInsets();
  const source = outfitById.get(id ?? copy ?? '');
  const [o, setO] = useState<OutfitInput>(source ? (copy ? { ...source, photoId: null, name: source.name && `${source.name} copy` } : source) : blank);
  const [uri, setUri] = useState<string | null>(null);
  const [sheet, setSheet] = useState(false);
  const [picker, setPicker] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (x: Partial<OutfitInput>) => setO((p) => ({ ...p, ...x }));
  const own = (k: 'styles' | 'occasions' | 'tags', base: string[]) => [...new Set([...base, ...outfits.flatMap((x) => x[k])])];
  const ready = !!(uri || o.photoId || o.clothingIds.length);

  const pick = async (from: 'camera' | 'gallery') => { setSheet(false); const [u] = await pickPhotos(from); if (u) setUri(u); };
  const save = async () => {
    setBusy(true);
    const saved = await change(async (r) => {
      let photoId = o.photoId;
      if (uri) { const p = await importPhoto(uri); await r.addPhoto(p.id, p.width, p.height); photoId = p.id; }
      const key = await r.saveOutfit({ ...o, photoId }, id);
      if (date) await r.addEntry(date, key);
      return key;
    });
    setBusy(false);
    if (!saved) return;
    if (date) router.dismissTo({ pathname: '/day/[date]', params: { date } }); else router.back();
  };
  const preview = { ...o, id: '', createdAt: 0, worn: 0, lastWorn: null };
  const cover = { width: '100%', aspectRatio: RATIO, borderRadius: 18 } as const;
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title={id ? 'Edit outfit' : 'New outfit'} onBack={router.back} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 26 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Outfit photo" onPress={() => setSheet(true)} style={{ alignSelf: 'center', width: '68%' }}>
          {uri ? <Image source={{ uri }} contentFit="contain" style={[cover, { backgroundColor: C.tile }]} /> : <Cover outfit={preview} size="full" style={cover} />}
          <View style={{ position: 'absolute', right: 10, bottom: 10, width: 42, height: 42, borderRadius: 21, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}><Icon name="camera-outline" color="#fff" /></View>
        </Pressable>
        {!uri && !o.photoId && <Txt size={14} color={C.soft} style={{ textAlign: 'center', marginTop: -14 }}>Add a photo, or let the clothes make the cover.</Txt>}
        <Field label="Clothes">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
            {o.clothingIds.map((c) => clothingById.get(c)).filter((c) => !!c).map((c) => (
              <View key={c.id}>
                <Photo id={c.photoId} style={{ width: 72, height: 96, borderRadius: 12 }} />
                <Pressable accessibilityRole="button" accessibilityLabel={`Remove ${c.name || c.category}`} hitSlop={8} onPress={() => set({ clothingIds: o.clothingIds.filter((x) => x !== c.id) })}
                  style={{ position: 'absolute', top: -6, right: -6, width: 24, height: 24, borderRadius: 12, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}><Icon name="close" size={14} color="#fff" /></Pressable>
              </View>
            ))}
            <Pressable accessibilityRole="button" accessibilityLabel="Add clothes" onPress={() => setPicker(true)} style={{ width: 72, height: 96, borderRadius: 12, borderWidth: 1.5, borderStyle: 'dashed', borderColor: C.faint, alignItems: 'center', justifyContent: 'center' }}><Icon name="plus" color={C.soft} /></Pressable>
          </View>
        </Field>
        <Field label="Name" hint="optional"><Input value={o.name} onChangeText={(name) => set({ name })} maxLength={60} /></Field>
        <Field label="Temperature" hint="used by the weather switch"><Chips options={TEMPERATURES.map((t) => t.label)} hints={TEMP_HINTS} value={o.temperatures} onChange={(temperatures) => set({ temperatures })} /></Field>
        <Field label="Weather" hint="none means any"><Chips options={WEATHERS} value={o.weathers} onChange={(weathers) => set({ weathers })} /></Field>
        <Field label="Style"><Chips options={own('styles', STYLES)} own="Other" value={o.styles} onChange={(styles) => set({ styles })} /></Field>
        <Field label="Occasion"><Chips options={own('occasions', OCCASIONS)} own="Other" value={o.occasions} onChange={(occasions) => set({ occasions })} /></Field>
        <Field label="Your tags"><Chips options={own('tags', [])} own="New tag" value={o.tags} onChange={(tags) => set({ tags })} /></Field>
        <Field label="Notes"><Input multiline value={o.notes} onChangeText={(notes) => set({ notes })} /></Field>
      </ScrollView>
      <View style={{ padding: 14, paddingBottom: insets.bottom + 14, borderTopWidth: 1, borderTopColor: C.line }}>
        <Button disabled={busy || !ready} label={busy ? 'Saving…' : ready ? 'Save' : 'Add clothes or a photo'} onPress={save} />
      </View>
      <ClothesPicker open={picker} value={o.clothingIds} onClose={() => setPicker(false)} onDone={(clothingIds) => set({ clothingIds })} />
      <Sheet open={sheet} onClose={() => setSheet(false)} title="Outfit photo">
        <View style={{ gap: 10 }}>
          <Button kind="plain" icon="image-outline" label="From your photos" onPress={() => pick('gallery')} />
          <Button kind="plain" icon="camera-outline" label="Take a photo" onPress={() => pick('camera')} />
          {!!(uri || o.photoId) && <Button kind="danger" icon="image-off-outline" label="Remove the photo" onPress={() => { setUri(null); set({ photoId: null }); setSheet(false); }} />}
        </View>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

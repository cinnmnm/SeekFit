import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { Alert, KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { usePhotoRoom } from '../../data/cloud.tsx';
import { useStore } from '../../data/store.tsx';
import { OCCASIONS, STYLES, TEMPERATURES, WEATHERS } from '../../lib/catalog.ts';
import { savePhoto, type NewPhoto } from '../../lib/photos.ts';
import type { OutfitInput } from '../../lib/types.ts';
import { CanvasScreen } from '../../ui/canvas.tsx';
import { ClothesPicker } from '../../ui/clothes-picker.tsx';
import { Button, C, Chips, Cover, Field, Header, Icon, Input, Note, OUTFIT_RATIO, Photo, RATIO, Txt, useBottomInset } from '../../ui/kit.tsx';
import { PhotoField } from '../../ui/photo-field.tsx';
import { photoQueue } from '../../ui/pick-photo.ts';
import { TEMP_HINTS } from '../../ui/wardrobe-filters.tsx';

const blank: OutfitInput = { name: '', notes: '', photoId: null, clothingIds: [], layout: null, styles: [], occasions: [], temperatures: [], weathers: [], tags: [] };

/** The key gives every photo of a series its own fresh form. */
export default function EditOutfit() {
  const { photos } = useLocalSearchParams<{ photos?: string }>();
  const [step, setStep] = useState(0);
  return <Form key={step} series={!!photos} onNext={() => { photoQueue.uris.shift(); if (photoQueue.uris.length) setStep(step + 1); else router.back(); }} />;
}

/** With series, the photo comes from the queue of photos that were chosen together. */
function Form({ series, onNext }: { series: boolean; onNext: () => void }) {
  const { id, copy, date } = useLocalSearchParams<{ id?: string; copy?: string; date?: string }>();
  const { outfitById, clothingById, outfits, change } = useStore();
  const { room, check } = usePhotoRoom();
  const bottom = useBottomInset();
  const source = outfitById.get(id ?? copy ?? '');
  const [o, setO] = useState<OutfitInput>(source ? (copy ? { ...source, photoId: null, name: source.name && `${source.name} copy` } : source) : blank);
  const [photo, setPhoto] = useState<NewPhoto | null>(series && photoQueue.uris[0] ? { uri: photoQueue.uris[0], source: null } : null);
  const left = series ? photoQueue.uris.length : 0;
  const [picker, setPicker] = useState(false);
  const [arranging, setArranging] = useState(false);
  const pictured = o.clothingIds.map((c) => clothingById.get(c)).filter((c) => !!c?.photoId).map((c) => c!);
  const arranged = (layout: OutfitInput['layout']) => {
    const use = () => { setPhoto(null); set({ layout, photoId: null }); setArranging(false); };
    if (!photo && !o.photoId) return use();
    Alert.alert('Use this instead of the photo?', 'The outfit will show your arrangement, and its photo will be removed.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Use it', onPress: use }]);
  };
  const [busy, setBusy] = useState(false);
  const set = (x: Partial<OutfitInput>) => setO((p) => ({ ...p, ...x }));
  const own = (k: 'styles' | 'occasions' | 'tags', base: string[]) => [...new Set([...base, ...outfits.flatMap((x) => x[k])])];
  const ready = !!(photo || o.photoId || o.clothingIds.length);

  const save = async () => {
    setBusy(true);
    const saved = await change(async (r) => {
      if (photo) await check(id, photo);
      const photoId = photo ? await savePhoto(r, photo) : o.photoId;
      const key = await r.saveOutfit({ ...o, photoId }, id);
      if (date) await r.addEntry(date, key);
      return key;
    });
    setBusy(false);
    if (!saved) return;
    if (series) onNext(); else if (date) router.dismissTo({ pathname: '/day/[date]', params: { date } }); else router.back();
  };
  const preview = { ...o, id: '', createdAt: 0, position: null, worn: 0, lastWorn: null };
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title={id ? 'Edit outfit' : series && photoQueue.total > 1 ? `New outfit, ${photoQueue.total - left + 1} of ${photoQueue.total}` : 'New outfit'} onBack={router.back} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 26 }}>
        {room && room.used >= room.limit && <Note icon="image-off-outline">{`All ${room.limit} photos your account has room for are in use, so no new ones can be added. For more room, contact Ania.`}</Note>}
        <PhotoField label="Outfit photo" ratio={OUTFIT_RATIO} photo={photo} photoId={o.photoId} onChange={setPhoto} onRemove={() => { setPhoto(null); set({ photoId: null }); }}>
          <Cover outfit={preview} size="full" style={{ width: '100%', aspectRatio: RATIO, borderRadius: 18 }} />
        </PhotoField>
        {!photo && !o.photoId && <Txt size={14} color={C.soft} style={{ textAlign: 'center', marginTop: -14 }}>Add a photo, or let the clothes make the cover.</Txt>}
        {!!pictured.length && (
          <View style={{ gap: 10 }}>
            <Button kind="plain" icon="vector-arrange-above" label={o.layout ? 'Change the arrangement' : 'Arrange the clothes'} onPress={() => setArranging(true)} />
            {o.layout && !photo && !o.photoId && <Pressable accessibilityRole="button" hitSlop={8} onPress={() => set({ layout: null })} style={{ alignSelf: 'center' }}><Txt size={14} w={600} color={C.accent}>Use the simple collage</Txt></Pressable>}
          </View>
        )}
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
      <View style={{ padding: 14, paddingBottom: bottom + 14, borderTopWidth: 1, borderTopColor: C.line }}>
        <Button disabled={busy || !ready} label={busy ? 'Saving…' : ready ? (left > 1 ? 'Save and next' : 'Save') : 'Add clothes or a photo'} onPress={save} />
      </View>
      <CanvasScreen open={arranging} clothes={pictured} layout={o.layout} onClose={() => setArranging(false)} onDone={arranged} />
      <ClothesPicker open={picker} value={o.clothingIds} onClose={() => setPicker(false)} onDone={(clothingIds) => set({ clothingIds })} />
    </KeyboardAvoidingView>
  );
}

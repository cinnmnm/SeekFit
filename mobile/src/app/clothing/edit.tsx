import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../../data/store.tsx';
import { CATEGORIES, COLORS, MATERIALS, SIZES } from '../../lib/catalog.ts';
import { importPhoto } from '../../lib/photos.ts';
import type { ClothingInput } from '../../lib/types.ts';
import { CarePicker } from '../../ui/care.tsx';
import { Button, C, Chips, Field, Header, Icon, Input, Photo, RATIO, Sheet, Txt } from '../../ui/kit.tsx';
import { photoQueue, pickPhotos } from '../../ui/pick-photo.ts';

const blank: ClothingInput = { name: '', category: '', size: '', brand: '', price: null, purchaseDate: null, notes: '', status: 'available', photoId: null, colors: [], materials: [], care: [], tags: [] };

/** The key gives every photo of a series its own fresh form. */
export default function EditClothing() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [step, setStep] = useState(0);
  return <Form key={step} id={id} onNext={() => { photoQueue.uris.shift(); if (!id && photoQueue.uris.length) setStep(step + 1); else router.back(); }} />;
}

function Form({ id, onNext }: { id?: string; onNext: () => void }) {
  const { clothingById, clothes, change } = useStore();
  const insets = useSafeAreaInsets();
  const old = id ? clothingById.get(id) : undefined;
  const [c, setC] = useState<ClothingInput>(old ?? blank);
  const [uri, setUri] = useState<string | null>(id ? null : photoQueue.uris[0] ?? null);
  const [price, setPrice] = useState(old?.price?.toString() ?? '');
  const [choosing, setChoosing] = useState(false);
  const [busy, setBusy] = useState(false);
  const set = (x: Partial<ClothingInput>) => setC((p) => ({ ...p, ...x }));
  const left = id ? 0 : photoQueue.uris.length;

  const amount = price.trim() ? Number(price.trim().replace(',', '.')) : null;
  const badPrice = amount !== null && !(amount >= 0);
  const hasPhoto = !!(uri || c.photoId);
  const missing = !hasPhoto ? 'Add a photo' : !c.category ? 'Choose a category' : badPrice ? 'Check the price' : null;

  const pick = async (from: 'camera' | 'gallery') => { setChoosing(false); const [u] = await pickPhotos(from); if (u) setUri(u); };
  const save = async () => {
    setBusy(true);
    const saved = await change(async (r) => {
      let photoId = c.photoId;
      if (uri) { const p = await importPhoto(uri); await r.addPhoto(p.id, p.width, p.height); photoId = p.id; }
      return r.saveClothing({ ...c, photoId, price: amount }, id);
    });
    setBusy(false);
    if (saved) onNext();
  };
  const ownTags = [...new Set(clothes.flatMap((x) => x.tags))];
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title={id ? 'Edit clothes' : photoQueue.total > 1 ? `New clothes, ${photoQueue.total - left + 1} of ${photoQueue.total}` : 'New clothes'} onBack={() => { photoQueue.uris = []; router.back(); }} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, gap: 26 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Change photo" onPress={() => setChoosing(true)} style={{ alignSelf: 'center', width: '68%' }}>
          {uri ? <Image source={{ uri }} contentFit="contain" style={{ width: '100%', aspectRatio: RATIO, borderRadius: 18, backgroundColor: C.tile }} /> : <Photo id={c.photoId} size="full" style={{ width: '100%', aspectRatio: RATIO, borderRadius: 18 }} />}
          <View style={{ position: 'absolute', right: 10, bottom: 10, width: 42, height: 42, borderRadius: 21, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}><Icon name="camera-outline" color="#fff" /></View>
        </Pressable>
        <Field label="Category"><Chips single options={CATEGORIES} own="Other" value={c.category ? [c.category] : []} onChange={([v]) => set({ category: v ?? '' })} /></Field>
        <Field label="Name" hint="optional"><Input value={c.name} onChangeText={(name) => set({ name })} placeholder="For example, blue linen shirt" maxLength={60} /></Field>
        <Field label="Colour"><Chips options={Object.keys(COLORS)} dots={COLORS} value={c.colors} onChange={(colors) => set({ colors })} /></Field>
        <Field label="Size"><Chips single options={SIZES} own="Other size" value={c.size ? [c.size] : []} onChange={([v]) => set({ size: v ?? '' })} /></Field>
        <Field label="Material"><Chips options={MATERIALS} own="Other" value={c.materials} onChange={(materials) => set({ materials })} /></Field>
        <Field label="Your tags"><Chips options={ownTags} own="New tag" value={c.tags} onChange={(tags) => set({ tags })} /></Field>
        <View style={{ flexDirection: 'row', gap: 12 }}>
          <View style={{ flex: 1 }}><Field label="Brand"><Input value={c.brand} onChangeText={(brand) => set({ brand })} maxLength={40} /></Field></View>
          <View style={{ flex: 1 }}><Field label="Price"><Input value={price} onChangeText={setPrice} keyboardType="decimal-pad" style={badPrice && { borderColor: C.danger }} /></Field></View>
        </View>
        <Field label="Notes"><Input multiline value={c.notes} onChangeText={(notes) => set({ notes })} /></Field>
        <CarePicker value={c.care} onChange={(care) => set({ care })} />
      </ScrollView>
      <View style={{ padding: 14, paddingBottom: insets.bottom + 14, borderTopWidth: 1, borderTopColor: C.line }}>
        <Button disabled={busy || !!missing} label={busy ? 'Saving…' : missing ?? (left > 1 ? 'Save and next' : 'Save')} onPress={save} />
      </View>
      <Sheet open={choosing} onClose={() => setChoosing(false)} title="Photo">
        <View style={{ gap: 10 }}><Button kind="plain" icon="image-outline" label="From your photos" onPress={() => pick('gallery')} /><Button kind="plain" icon="camera-outline" label="Take a photo" onPress={() => pick('camera')} /></View>
      </Sheet>
    </KeyboardAvoidingView>
  );
}

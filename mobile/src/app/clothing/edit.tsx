import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, ScrollView, View } from 'react-native';
import { usePhotoRoom } from '../../data/cloud.tsx';
import { useStore } from '../../data/store.tsx';
import { CATEGORIES, MATERIALS, SIZES } from '../../lib/catalog.ts';
import { photoUri, savePhoto, type NewPhoto } from '../../lib/photos.ts';
import type { ClothingInput } from '../../lib/types.ts';
import { CarePicker } from '../../ui/care.tsx';
import { ColorField } from '../../ui/color-field.tsx';
import { Button, C, Chips, Field, Header, Input, Note, useBottomInset } from '../../ui/kit.tsx';
import { PhotoField } from '../../ui/photo-field.tsx';
import { photoQueue } from '../../ui/pick-photo.ts';

const blank: ClothingInput = { name: '', category: '', size: '', brand: '', price: null, purchaseDate: null, notes: '', status: 'available', photoId: null, colors: [], materials: [], care: [], tags: [] };

/** The key gives every photo of a series its own fresh form. */
export default function EditClothing() {
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [step, setStep] = useState(0);
  return <Form key={step} id={id} onNext={() => { photoQueue.uris.shift(); if (!id && photoQueue.uris.length) setStep(step + 1); else router.back(); }} />;
}

function Form({ id, onNext }: { id?: string; onNext: () => void }) {
  const { clothingById, clothes, change } = useStore();
  const { room, check } = usePhotoRoom();
  const bottom = useBottomInset();
  const old = id ? clothingById.get(id) : undefined;
  const [c, setC] = useState<ClothingInput>(old ?? blank);
  const [photo, setPhoto] = useState<NewPhoto | null>(!id && photoQueue.uris[0] ? { uri: photoQueue.uris[0], source: null } : null);
  const [price, setPrice] = useState(old?.price?.toString() ?? '');
  const [busy, setBusy] = useState(false);
  const set = (x: Partial<ClothingInput>) => setC((p) => ({ ...p, ...x }));
  const left = id ? 0 : photoQueue.uris.length;

  const amount = price.trim() ? Number(price.trim().replace(',', '.')) : null;
  const badPrice = amount !== null && !(amount >= 0);
  const hasPhoto = !!(photo || c.photoId);
  const missing = !hasPhoto ? 'Add a photo' : !c.category ? 'Choose a category' : badPrice ? 'Check the price' : null;

  const save = async () => {
    setBusy(true);
    const saved = await change(async (r) => {
      if (photo) await check(id, photo);
      const photoId = photo ? await savePhoto(r, photo) : c.photoId;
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
        {room && room.used >= room.limit && <Note icon="image-off-outline">{`All ${room.limit} photos your account has room for are in use, so no new ones can be added. For more room, contact Ania.`}</Note>}
        <PhotoField label="Photo" photo={photo} photoId={c.photoId} onChange={setPhoto} />
        <Field label="Category"><Chips single options={CATEGORIES} own="Other" value={c.category ? [c.category] : []} onChange={([v]) => set({ category: v ?? '' })} /></Field>
        <Field label="Name" hint="optional"><Input value={c.name} onChangeText={(name) => set({ name })} placeholder="For example, blue linen shirt" maxLength={60} /></Field>
        <ColorField value={c.colors} onChange={(colors) => set({ colors })} photo={photo?.uri ?? (c.photoId && photoUri(c.photoId, 'full'))} />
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
      <View style={{ padding: 14, paddingBottom: bottom + 14, borderTopWidth: 1, borderTopColor: C.line }}>
        <Button disabled={busy || !!missing} label={busy ? 'Saving…' : missing ?? (left > 1 ? 'Save and next' : 'Save')} onPress={save} />
      </View>
    </KeyboardAvoidingView>
  );
}

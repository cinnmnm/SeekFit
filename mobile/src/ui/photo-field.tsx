import { Image } from 'expo-image';
import { useEffect, useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import type { Rect } from '../lib/crop.ts';
import type { PhotoHistory } from '../data/repo.ts';
import { showError, useStore } from '../data/store.tsx';
import { isUnchanged, parseColours, type Colours } from '../lib/adjust.ts';
import { refUri, type NewPhoto, type PhotoRef } from '../lib/photos.ts';
import { adjustPhoto, AdjustScreen, canAdjust } from './adjust.tsx';
import { CropScreen } from './crop.tsx';
import { canCutOut, CutoutScreen } from './cutout.tsx';
import { Button, C, Icon, Photo, RATIO, Sheet, type IconName } from './kit.tsx';
import { pickPhotos } from './pick-photo.ts';

type Props = {
  label: string;
  /** A new photo that is not saved yet. It wins over the saved one. */
  photo: NewPhoto | null; photoId: string | null;
  onChange: (photo: NewPhoto | null) => void;
  onRemove?: () => void;
  /** Width / height of its gallery tile, offered when cropping. */
  ratio?: number;
  /** Shown when there is no photo. */
  children?: ReactElement;
};

const frame = { width: '100%', aspectRatio: RATIO, borderRadius: 18 } as const;

const Round = ({ icon, label, onPress }: { icon: IconName; label: string; onPress: () => void }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} hitSlop={5} onPress={onPress} style={({ pressed }) => ({ width: 42, height: 42, borderRadius: 21, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.6 : 1 })}><Icon name={icon} color="#fff" /></Pressable>
);

/** The large photo in the edit forms, with choosing, cropping, changing the colours, removing the background and removing the photo. */
export function PhotoField({ label, photo, photoId, onChange, onRemove, ratio = RATIO, children }: Props) {
  const [sheet, setSheet] = useState(false);
  const { repo } = useStore();
  const [cropping, setCropping] = useState(false);
  const [cutting, setCutting] = useState(false);
  const [adjusting, setAdjusting] = useState(false);
  /** How the saved photo was made. */
  const [saved, setSaved] = useState<PhotoHistory | null>(null);
  useEffect(() => {
    let live = true;
    if (photoId) repo.photoHistory(photoId).then((s) => { if (live) setSaved(s); }, () => {}); else setSaved(null);
    return () => { live = false; };
  }, [repo, photoId]);
  /** The photo before cropping, so that a second crop can take back what the first one cut off. */
  const [origin, setOrigin] = useState<{ photo: PhotoRef; rect: Rect } | null>(null);
  const uri = photo?.uri ?? null;
  const has = !!(uri || photoId);
  const ref = (id?: string | null): PhotoRef | null => (id ? { id } : null);
  /** The photo with its background, if that was removed. */
  const before = photo ? photo.source : ref(saved?.sourceId);
  const cutout = (photo ? photo.cutout : saved?.cutout) ?? null;
  const colours = parseColours(photo ? photo.colours : saved?.colours);
  /** The photo without colour changes. Cutting and cropping start from it, and the colours are then applied again. */
  const plain = (photo ? photo.plain ?? { uri: photo.uri } : ref(saved?.plainId) ?? ref(photoId)) ?? null;
  const whole = before ?? plain;
  const uncropped = origin?.photo ?? plain;

  const change = async (p: PhotoRef, by: { source: PhotoRef | null; cutout: string | null; colours: Colours }) => {
    if (!isUnchanged(by.colours) && canAdjust) onChange({ uri: await adjustPhoto(refUri(p), by.colours), source: by.source, cutout: by.cutout, plain: p, colours: JSON.stringify(by.colours) });
    else onChange('id' in p && p.id === photoId ? null : { uri: refUri(p), source: by.source, cutout: by.cutout });
  };
  const start = (open: (v: boolean) => void) => () => { setSheet(false); open(true); };
  const cut = start(setCutting), crop = start(setCropping), adjust = start(setAdjusting);
  const pick = async (from: 'camera' | 'gallery') => { setSheet(false); const [u] = await pickPhotos(from); if (u) { setOrigin(null); onChange({ uri: u, source: null }); } };
  return (
    <View style={{ alignSelf: 'center', width: '68%' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setSheet(true)}>
        {uri ? <Image source={{ uri }} contentFit="contain" style={[frame, { backgroundColor: C.tile }]} /> : photoId || !children ? <Photo id={photoId} size="full" style={frame} /> : children}
      </Pressable>
      <View style={{ position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', gap: 10 }}>
        {has && canCutOut && <Round icon="content-cut" label="Remove the background" onPress={cut} />}
        {has && canAdjust && <Round icon="tune-variant" label="Adjust the colours" onPress={adjust} />}
        {has && <Round icon="crop" label="Crop the photo" onPress={crop} />}
        <Round icon="camera-outline" label="Change the photo" onPress={() => setSheet(true)} />
      </View>
      <Sheet open={sheet} onClose={() => setSheet(false)} title={label}>
        <View style={{ gap: 10 }}>
          {has && <Button kind="plain" icon="crop" label="Crop the photo" onPress={crop} />}
          {has && canAdjust && <Button kind="plain" icon="tune-variant" label="Adjust the colours" onPress={adjust} />}
          {has && canCutOut && <Button kind="plain" icon="content-cut" label={before ? 'Adjust the cut-out' : 'Remove the background'} onPress={cut} />}
          {before && <Button kind="plain" icon="image-filter-hdr" label="Bring the background back" onPress={() => { setOrigin(null); setSheet(false); void change(before, { source: null, cutout: null, colours }).catch(showError); }} />}
          <Button kind="plain" icon="image-outline" label="From your photos" onPress={() => pick('gallery')} />
          <Button kind="plain" icon="camera-outline" label="Take a photo" onPress={() => pick('camera')} />
          {has && onRemove && <Button kind="danger" icon="image-off-outline" label="Remove the photo" onPress={() => { setOrigin(null); setSheet(false); onRemove(); }} />}
        </View>
      </Sheet>
      {whole && (
        <CutoutScreen open={cutting} uri={refUri(whole)} work={cutout} ratio={ratio} onClose={() => setCutting(false)}
          onDone={async (u, work) => { await change({ uri: u }, { source: whole, cutout: work, colours }); setOrigin(null); setCutting(false); }} />
      )}
      {uncropped && (
        <CropScreen open={cropping} uri={refUri(uncropped)} ratio={ratio} rect={origin?.rect ?? null} onClose={() => setCropping(false)}
          onDone={async (cropped, rect) => { await change(cropped ? { uri: cropped } : uncropped, { source: before, cutout, colours }); setOrigin(cropped ? { photo: uncropped, rect } : null); setCropping(false); }} />
      )}
      {plain && <AdjustScreen open={adjusting} uri={refUri(plain)} colours={colours} onClose={() => setAdjusting(false)} onDone={async (c) => { await change(plain, { source: before, cutout, colours: c }); setAdjusting(false); }} />}
    </View>
  );
}

import { Image } from 'expo-image';
import { useEffect, useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import type { Rect } from '../lib/crop.ts';
import { useStore } from '../data/store.tsx';
import { photoUri, type NewPhoto } from '../lib/photos.ts';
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

/** The large photo in the edit forms, with choosing, cropping, removing the background and removing the photo. */
export function PhotoField({ label, photo, photoId, onChange, onRemove, ratio = RATIO, children }: Props) {
  const [sheet, setSheet] = useState(false);
  const { repo } = useStore();
  const [cropping, setCropping] = useState(false);
  const [cutting, setCutting] = useState(false);
  /** What the saved photo looked like before its background was removed. */
  const [savedSource, setSavedSource] = useState<{ id: string; cutout: string | null } | null>(null);
  useEffect(() => {
    let live = true;
    if (photoId) repo.photoSource(photoId).then((s) => { if (live) setSavedSource(s); }, () => {}); else setSavedSource(null);
    return () => { live = false; };
  }, [repo, photoId]);
  /** The photo before cropping, so that a second crop can take back what the first one cut off. */
  const [origin, setOrigin] = useState<{ uri: string; saved: boolean; rect: Rect } | null>(null);
  const uri = photo?.uri ?? null;
  const has = !!(uri || photoId);
  /** The photo with its background, if that was removed. */
  const before: NewPhoto['source'] = photo ? photo.source : savedSource ? { id: savedSource.id } : null;
  const cutout = (photo ? photo.cutout : savedSource?.cutout) ?? null;
  const whole = before ? ('id' in before ? photoUri(before.id, 'full') : before.uri) : uri ?? (photoId && photoUri(photoId, 'full'));
  const cut = () => { setSheet(false); setCutting(true); };
  const source = origin?.uri ?? uri ?? (photoId && photoUri(photoId, 'full'));
  const pick = async (from: 'camera' | 'gallery') => { setSheet(false); const [u] = await pickPhotos(from); if (u) { setOrigin(null); onChange({ uri: u, source: null }); } };
  const crop = () => { setSheet(false); setCropping(true); };
  return (
    <View style={{ alignSelf: 'center', width: '68%' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setSheet(true)}>
        {uri ? <Image source={{ uri }} contentFit="contain" style={[frame, { backgroundColor: C.tile }]} /> : photoId || !children ? <Photo id={photoId} size="full" style={frame} /> : children}
      </Pressable>
      <View style={{ position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', gap: 10 }}>
        {has && canCutOut && <Round icon="content-cut" label="Remove the background" onPress={cut} />}
        {has && <Round icon="crop" label="Crop the photo" onPress={crop} />}
        <Round icon="camera-outline" label="Change the photo" onPress={() => setSheet(true)} />
      </View>
      <Sheet open={sheet} onClose={() => setSheet(false)} title={label}>
        <View style={{ gap: 10 }}>
          {has && <Button kind="plain" icon="crop" label="Crop the photo" onPress={crop} />}
          {has && canCutOut && <Button kind="plain" icon="content-cut" label={before ? 'Adjust the cut-out' : 'Remove the background'} onPress={cut} />}
          {before && <Button kind="plain" icon="image-filter-hdr" label="Bring the background back" onPress={() => { setOrigin(null); setSheet(false); onChange({ uri: whole!, source: null }); }} />}
          <Button kind="plain" icon="image-outline" label="From your photos" onPress={() => pick('gallery')} />
          <Button kind="plain" icon="camera-outline" label="Take a photo" onPress={() => pick('camera')} />
          {has && onRemove && <Button kind="danger" icon="image-off-outline" label="Remove the photo" onPress={() => { setOrigin(null); setSheet(false); onRemove(); }} />}
        </View>
      </Sheet>
      {whole && (
        <CutoutScreen open={cutting} uri={whole} work={cutout} ratio={ratio} onClose={() => setCutting(false)}
          onDone={(u, work) => {
            setOrigin(null);
            onChange({ uri: u, source: before ?? (photo || !photoId ? { uri: whole } : { id: photoId }), cutout: work });
            setCutting(false);
          }} />
      )}
      {source && (
        <CropScreen open={cropping} uri={source} ratio={ratio} rect={origin?.rect ?? null} onClose={() => setCropping(false)}
          onDone={(cropped, rect) => {
            const saved = origin?.saved ?? !uri;
            setOrigin(cropped ? { uri: source, saved, rect } : null);
            onChange(cropped ? { uri: cropped, source: before, cutout } : saved ? null : { uri: source, source: before, cutout });
            setCropping(false);
          }} />
      )}
    </View>
  );
}

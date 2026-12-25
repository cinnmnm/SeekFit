import { Image } from 'expo-image';
import { useState, type ReactElement } from 'react';
import { Pressable, View } from 'react-native';
import type { Rect } from '../lib/crop.ts';
import { photoUri } from '../lib/photos.ts';
import { CropScreen } from './crop.tsx';
import { Button, C, Icon, Photo, RATIO, Sheet, type IconName } from './kit.tsx';
import { pickPhotos } from './pick-photo.ts';

type Props = {
  label: string;
  /** A new photo that is not saved yet. It wins over the saved one. */
  uri: string | null; photoId: string | null;
  onChange: (uri: string | null) => void;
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

/** The large photo in the edit forms, with choosing, cropping and removing. */
export function PhotoField({ label, uri, photoId, onChange, onRemove, ratio = RATIO, children }: Props) {
  const [sheet, setSheet] = useState(false);
  const [cropping, setCropping] = useState(false);
  /** The photo before cropping, so that a second crop can take back what the first one cut off. */
  const [origin, setOrigin] = useState<{ uri: string; saved: boolean; rect: Rect } | null>(null);
  const has = !!(uri || photoId);
  const source = origin?.uri ?? uri ?? (photoId && photoUri(photoId, 'full'));
  const pick = async (from: 'camera' | 'gallery') => { setSheet(false); const [u] = await pickPhotos(from); if (u) { setOrigin(null); onChange(u); } };
  const crop = () => { setSheet(false); setCropping(true); };
  return (
    <View style={{ alignSelf: 'center', width: '68%' }}>
      <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={() => setSheet(true)}>
        {uri ? <Image source={{ uri }} contentFit="contain" style={[frame, { backgroundColor: C.tile }]} /> : photoId || !children ? <Photo id={photoId} size="full" style={frame} /> : children}
      </Pressable>
      <View style={{ position: 'absolute', right: 10, bottom: 10, flexDirection: 'row', gap: 10 }}>
        {has && <Round icon="crop" label="Crop the photo" onPress={crop} />}
        <Round icon="camera-outline" label="Change the photo" onPress={() => setSheet(true)} />
      </View>
      <Sheet open={sheet} onClose={() => setSheet(false)} title={label}>
        <View style={{ gap: 10 }}>
          {has && <Button kind="plain" icon="crop" label="Crop the photo" onPress={crop} />}
          <Button kind="plain" icon="image-outline" label="From your photos" onPress={() => pick('gallery')} />
          <Button kind="plain" icon="camera-outline" label="Take a photo" onPress={() => pick('camera')} />
          {has && onRemove && <Button kind="danger" icon="image-off-outline" label="Remove the photo" onPress={() => { setOrigin(null); setSheet(false); onRemove(); }} />}
        </View>
      </Sheet>
      {source && (
        <CropScreen open={cropping} uri={source} ratio={ratio} rect={origin?.rect ?? null} onClose={() => setCropping(false)}
          onDone={(cropped, rect) => {
            const saved = origin?.saved ?? !uri;
            setOrigin(cropped ? { uri: source, saved, rect } : null);
            onChange(cropped ?? (saved ? null : source));
            setCropping(false);
          }} />
      )}
    </View>
  );
}

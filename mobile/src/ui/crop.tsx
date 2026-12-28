import { Image, type ImageRef } from 'expo-image';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Modal, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { showError } from '../data/store.tsx';
import { dragCrop, fitIn, isWhole, WHOLE, type Grip, type Rect } from '../lib/crop.ts';
import { cropPhoto } from '../lib/photos.ts';
import { Button, C, Chip, Header, useBottomInset } from './kit.tsx';

type Props = { uri: string; rect: Rect | null; /** Width / height of the gallery tile. */ ratio: number; onClose: () => void; /** The new file, or null when the whole photo is kept. */ onDone: (cropped: string | null, rect: Rect) => Promise<void> };

export const CropScreen = ({ open, ...p }: Props & { open: boolean }) => (
  <Modal visible={open} animationType="slide" onRequestClose={p.onClose} statusBarTranslucent navigationBarTranslucent>
    <SafeAreaProvider>{open && <Crop {...p} />}</SafeAreaProvider>
  </Modal>
);

/** Room around the photo. It keeps the corners away from the screen edges, where Android takes a drag for "back". */
const EDGE = 34;
/** How far from a corner or side a touch still takes hold of it. */
const REACH = 30;

function Crop({ uri, rect: before, ratio: tile, onClose, onDone }: Props) {
  const bottom = useBottomInset();
  const [photo, setPhoto] = useState<ImageRef | null>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const [rect, setRect] = useState<Rect>(before ?? WHOLE);
  const [locked, setLocked] = useState(!before);
  const [busy, setBusy] = useState(false);
  const hold = useRef<{ x: number; y: number; rect: Rect; grip: Grip } | null>(null);

  useEffect(() => {
    let live = true;
    Image.loadAsync(uri, { maxWidth: 1600, maxHeight: 1600 }).then((p) => {
      if (!live) return;
      setPhoto(p);
      const gallery = tile / (p.width / p.height);
      if (before) setLocked(Math.abs(before.w / before.h - gallery) < 0.01); else setRect(fitIn(WHOLE, gallery));
    }, (e) => { if (live) { showError(e); onClose(); } });
    return () => { live = false; };
    // Only the photo it was opened with matters.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [uri]);

  const ratio = photo ? photo.width / photo.height : 1;
  const shape = tile / ratio;
  const width = Math.max(1, Math.min(area.width - EDGE * 2, (area.height - EDGE * 2) * ratio)), height = width / ratio;
  const left = (area.width - width) / 2, top = (area.height - height) / 2;
  const frame = { left: left + rect.x * width, top: top + rect.y * height, width: rect.w * width, height: rect.h * height };

  const grab = (e: GestureResponderEvent) => {
    const { locationX: x, locationY: y, pageX, pageY } = e.nativeEvent;
    const near = (p: number, start: number, length: number): -1 | 0 | 1 => {
      const a = Math.abs(p - start), b = Math.abs(p - start - length);
      // In a small frame the middle third still moves it.
      const reach = Math.min(REACH, Math.max(12, length / 3));
      if (Math.min(a, b) > reach && p > start && p < start + length) return 0;
      return Math.min(a, b) > REACH ? 0 : a < b ? -1 : 1;
    };
    const grip: Grip = { x: near(x, frame.left, frame.width), y: near(y, frame.top, frame.height) };
    hold.current = { x: pageX, y: pageY, rect, grip: locked && (!grip.x || !grip.y) ? { x: 0, y: 0 } : grip };
    return true;
  };
  const drag = (e: GestureResponderEvent) => {
    const h = hold.current;
    if (h) setRect(dragCrop(h.rect, h.grip, (e.nativeEvent.pageX - h.x) / width, (e.nativeEvent.pageY - h.y) / height, locked ? shape : null));
  };
  const save = async () => {
    setBusy(true);
    try { await onDone(isWhole(rect) ? null : await cropPhoto(uri, rect), rect); } catch (e) { showError(e); setBusy(false); }
  };
  const shade = (style: object) => <View style={[S.shade, style]} />;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Crop photo" onBack={onClose} />
      <View accessibilityLabel="Crop area" style={{ flex: 1 }} onLayout={(e) => setArea(e.nativeEvent.layout)}
        onStartShouldSetResponder={() => !!photo && !busy} onResponderTerminationRequest={() => false} onResponderGrant={grab} onResponderMove={drag} onResponderRelease={() => { hold.current = null; }}>
        {!photo ? <ActivityIndicator color={C.accent} style={{ flex: 1 }} /> : (
          <View pointerEvents="none" style={StyleSheet.absoluteFill}>
            <Image source={photo} contentFit="fill" style={{ position: 'absolute', left, top, width, height }} />
            {shade({ left, top, width, height: frame.top - top })}
            {shade({ left, top: frame.top + frame.height, width, height: Math.max(0, top + height - frame.top - frame.height) })}
            {shade({ left, top: frame.top, width: frame.left - left, height: frame.height })}
            {shade({ left: frame.left + frame.width, top: frame.top, width: Math.max(0, left + width - frame.left - frame.width), height: frame.height })}
            <View style={[S.frame, frame]}>
              {[1, 2].map((n) => <View key={n} style={[S.line, { left: `${n * 33.33}%`, top: 0, bottom: 0, width: StyleSheet.hairlineWidth }]} />)}
              {[1, 2].map((n) => <View key={n} style={[S.line, { top: `${n * 33.33}%`, left: 0, right: 0, height: StyleSheet.hairlineWidth }]} />)}
              <View style={[S.corner, { left: -5, top: -5, borderLeftWidth: 5, borderTopWidth: 5 }]} />
              <View style={[S.corner, { right: -5, top: -5, borderRightWidth: 5, borderTopWidth: 5 }]} />
              <View style={[S.corner, { left: -5, bottom: -5, borderLeftWidth: 5, borderBottomWidth: 5 }]} />
              <View style={[S.corner, { right: -5, bottom: -5, borderRightWidth: 5, borderBottomWidth: 5 }]} />
            </View>
          </View>
        )}
      </View>
      <View style={{ padding: 14, paddingBottom: bottom + 14, gap: 14 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
          <Chip label="Gallery shape" on={locked} onPress={() => { setLocked(true); setRect(fitIn(rect, shape)); }} />
          <Chip label="Free" on={!locked} onPress={() => setLocked(false)} />
          <Chip label="Whole photo" onPress={() => { setLocked(false); setRect(WHOLE); }} />
        </View>
        <Button disabled={!photo || busy} label={busy ? 'Cropping…' : 'Done'} onPress={save} />
      </View>
    </View>
  );
}

const S = StyleSheet.create({
  shade: { position: 'absolute', backgroundColor: '#172226a6' },
  frame: { position: 'absolute', borderWidth: 1, borderColor: '#fff' },
  line: { position: 'absolute', backgroundColor: '#ffffffb0' },
  corner: { position: 'absolute', width: 26, height: 26, borderColor: C.accent },
});

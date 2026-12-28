import { useRef, useState } from 'react';
import { Alert, Modal, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { arrange, dragPiece, fitLayout, OUTFIT_SHAPE, pieceAt, type Point } from '../lib/canvas.ts';
import type { Clothing, Piece } from '../lib/types.ts';
import { Button, C, Chip, Header, IconButton, Photo, pieceStyle, Txt, useBottomInset } from './kit.tsx';

type Props = { /** With photos only. */ clothes: Clothing[]; layout: Piece[] | null; onClose: () => void; onDone: (layout: Piece[]) => void };

export function CanvasScreen({ open, ...p }: Props & { open: boolean }) {
  const leave = useRef(p.onClose);
  return (
    <Modal visible={open} animationType="slide" onRequestClose={() => leave.current()} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>{open && <Canvas {...p} back={leave} />}</SafeAreaProvider>
    </Modal>
  );
}

function Canvas({ clothes, layout, onClose, onDone, back }: Props & { back: { current: () => void } }) {
  const bottom = useBottomInset();
  const [pieces, setPieces] = useState(() => fitLayout(layout, clothes));
  const [before] = useState(pieces);
  const [chosen, setChosen] = useState<string | null>(null);
  const [area, setArea] = useState({ width: 0, height: 0 });
  const height = Math.min(area.height - 20, (area.width - 40) / OUTFIT_SHAPE), stage = { width: Math.max(1, height * OUTFIT_SHAPE), height: Math.max(1, height) };
  const left = (area.width - stage.width) / 2, top = (area.height - stage.height) / 2;
  /** The piece as it was when the fingers now on the screen came down. */
  const hold = useRef<{ piece: Piece; from: Point[]; alone: boolean } | null>(null);
  const photo = (id: string) => clothes.find((c) => c.id === id)?.photoId ?? null;

  const fingers = (e: GestureResponderEvent) => e.nativeEvent.touches.slice(0, 2).map((t) => ({ x: t.pageX, y: t.pageY }));
  const down = (e: GestureResponderEvent) => {
    const hit = pieceAt(pieces, { x: e.nativeEvent.locationX - left, y: e.nativeEvent.locationY - top }, stage);
    const piece = hit ?? pieces.find((p) => p.id === chosen);
    setChosen(hit?.id ?? null);
    // Next to the pieces, two fingers still resize and turn the chosen one, which is easier for small ones.
    hold.current = piece ? { piece, from: fingers(e), alone: !hit } : null;
  };
  const move = (e: GestureResponderEvent) => {
    const h = hold.current, now = fingers(e);
    if (!h || !now.length) return;
    if (now.length !== h.from.length) {
      hold.current = { ...h, piece: pieces.find((p) => p.id === h.piece.id) ?? h.piece, from: now };
      if (now.length === 2) setChosen(h.piece.id);
      return;
    }
    if (h.alone && now.length < 2) return;
    const next = dragPiece(h.piece, h.from, now, stage);
    setPieces((l) => l.map((p) => (p.id === next.id ? next : p)));
  };
  const change = (f: (p: Piece, rest: Piece[]) => Piece[]) => setPieces((l) => { const p = l.find((x) => x.id === chosen); return p ? f(p, l.filter((x) => x !== p)) : l; });
  back.current = () => {
    if (JSON.stringify(pieces) === JSON.stringify(before)) return onClose();
    Alert.alert('Leave without saving?', 'What you just changed will be lost.', [{ text: 'Stay', style: 'cancel' }, { text: 'Leave', onPress: onClose }]);
  };
  const outline = pieces.find((p) => p.id === chosen);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Arrange outfit" onBack={() => back.current()} right={<IconButton name="restore" label="Arrange for me" onPress={() => { setChosen(null); setPieces(arrange(clothes)); }} />} />
      <View accessibilityLabel="Canvas" style={{ flex: 1 }} onLayout={(e) => setArea(e.nativeEvent.layout)}
        onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false} onResponderGrant={down} onResponderMove={move} onResponderRelease={() => { hold.current = null; }}>
        {/* Photos loaded before the size is known would stay blurry. */}
        {area.width > 0 && <View pointerEvents="none" style={[S.stage, { left, top, ...stage }]}>
          {pieces.map((p) => <Photo key={p.id} id={photo(p.id)} size="full" style={[pieceStyle(p), { backgroundColor: 'transparent' }]} />)}
          {outline && <View style={[pieceStyle(outline), S.outline]} />}
        </View>}
      </View>
      <View style={{ padding: 14, paddingBottom: bottom + 14, gap: 12 }}>
        <Txt size={14} color={C.soft} style={{ textAlign: 'center' }}>Drag to move. Resize and turn with two fingers.{'\n'}Clothes without their background look best.</Txt>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, opacity: chosen ? 1 : 0.4 }} pointerEvents={chosen ? 'auto' : 'none'}>
          <Chip label="To the front" onPress={() => change((p, rest) => [...rest, p])} />
          <Chip label="To the back" onPress={() => change((p, rest) => [p, ...rest])} />
          <Chip label="Straighten" onPress={() => setPieces((l) => l.map((p) => (p.id === chosen ? { ...p, r: 0 } : p)))} />
        </View>
        <Button label="Done" onPress={() => onDone(pieces)} />
      </View>
    </View>
  );
}

const S = StyleSheet.create({
  stage: { position: 'absolute', backgroundColor: C.tile, borderRadius: 14, overflow: 'hidden' },
  outline: { borderWidth: 2, borderColor: C.accent, borderRadius: 8 },
});

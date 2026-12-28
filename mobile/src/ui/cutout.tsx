import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { useEffect, useRef, useState, type ComponentType, type Ref, type RefObject } from 'react';
import { ActivityIndicator, Alert, Modal, View, type ViewStyle } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { showError } from '../data/store.tsx';
import { Button, C, Chip, Header, IconButton, Txt, useBottomInset } from './kit.tsx';
import { Slider } from './slider.tsx';

type State = { busy: 'opening' | 'finding' | ''; ready: boolean; steps: number; /** Since it was opened. */ changed: boolean };
type Editor = { undo: () => Promise<void>; save: (ratio: number) => Promise<{ uri: string; work: string }> };
type NativeProps = {
  ref: Ref<Editor>; style: ViewStyle; uri: string; work: string | null; brush: boolean; keep: boolean; brushSize: number; soft: boolean;
  onChange: (e: { nativeEvent: State }) => void; onProblem: (e: { nativeEvent: { message: string } }) => void;
};

/** Expo Go does not contain it. */
export const canCutOut = !!requireOptionalNativeModule('SeekFitCutout');
const Canvas = canCutOut ? requireNativeView('SeekFitCutout') as ComponentType<NativeProps> : null;

type Props = { uri: string; /** Earlier work on this photo, to go on from there. */ work: string | null; /** Width / height of the gallery tile. */ ratio: number; onClose: () => void; onDone: (uri: string, work: string) => Promise<void> };

export function CutoutScreen({ open, ...p }: Props & { open: boolean }) {
  /** Android's back gesture asks the same question as the arrow. */
  const leave = useRef(p.onClose);
  return (
    <Modal visible={open} animationType="slide" onRequestClose={() => leave.current()} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>{open && Canvas && <Cutout {...p} back={leave} />}</SafeAreaProvider>
    </Modal>
  );
}

/** The brush's width on the screen for a place on the slider (0–1). Small sizes get as much room as large ones; the smallest is about three pixels. */
const MAX_BRUSH = 100;
const brushAt = (place: number) => MAX_BRUSH ** place;
const HINTS = {
  tapKeep: 'Tap what you want to keep, and any missing parts.',
  tapRemove: 'Tap anything that does not belong to it.',
  brushKeep: 'Paint what should come back, just above your finger.',
  brushRemove: 'Paint what should go away, just above your finger.',
};

function Cutout({ uri, work, ratio, onClose, onDone, back }: Props & { back: RefObject<() => void> }) {
  const bottom = useBottomInset();
  const editor = useRef<Editor>(null);
  const [state, setState] = useState<State>({ busy: 'opening', ready: false, steps: 0, changed: false });
  const [brush, setBrush] = useState(false);
  const [keep, setKeep] = useState(true);
  const [place, setPlace] = useState(0.7);
  const [sizing, setSizing] = useState(false);
  const [soft, setSoft] = useState(false);
  const size = brushAt(place);
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try { const r = await editor.current!.save(ratio); await onDone(r.uri, r.work); } catch (e) { showError(e); setSaving(false); }
  };
  const leave = () => {
    if (!state.changed) return onClose();
    Alert.alert('Leave without saving?', 'What you just changed will be lost.', [{ text: 'Stay', style: 'cancel' }, { text: 'Leave', onPress: onClose }]);
  };
  useEffect(() => { back.current = leave; });
  const hint = state.busy === 'opening' ? 'Getting the photo ready…' : HINTS[`${brush ? 'brush' : 'tap'}${keep ? 'Keep' : 'Remove'}`];
  const NativeCanvas = Canvas!;
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Remove background" onBack={leave} right={<IconButton name="undo" label="Undo" color={state.steps ? C.ink : C.faint} onPress={() => void editor.current?.undo()} />} />
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <NativeCanvas ref={editor} style={{ flex: 1 }} uri={uri} work={work} brush={brush} keep={keep} brushSize={size} soft={soft}
          onChange={(e) => setState(e.nativeEvent)}
          onProblem={() => { setBrush(true); setKeep(false); showError(new Error('Finding clothes by tapping did not work for this photo. You can still use the brush.')); }} />
        {sizing && (
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, top: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ width: 124, height: 124, borderRadius: 20, backgroundColor: '#ffffffe6', alignItems: 'center', justifyContent: 'center', elevation: 4 }}>
              <View style={soft
                ? { width: size, height: size, borderRadius: size / 2, backgroundImage: `radial-gradient(circle closest-side, ${C.ink} 25%, ${C.ink}00 100%)` }
                : { width: size, height: size, borderRadius: size / 2, backgroundColor: C.ink }} />
            </View>
          </View>
        )}
        {!!state.busy && <ActivityIndicator pointerEvents="none" color={C.accent} size="large" style={{ position: 'absolute', alignSelf: 'center', top: 24 }} />}
      </View>
      <View style={{ padding: 14, paddingBottom: bottom + 14, gap: 12 }}>
        <Txt size={14} color={C.soft} style={{ textAlign: 'center' }}>{hint}</Txt>
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
          <Chip label="Tap" on={!brush} onPress={() => setBrush(false)} />
          <Chip label="Brush" on={brush} onPress={() => setBrush(true)} />
          <View style={{ width: 1, backgroundColor: C.line, marginHorizontal: 6 }} />
          <Chip label="Keep" on={keep} onPress={() => setKeep(true)} />
          <Chip label="Remove" on={!keep} onPress={() => setKeep(false)} />
        </View>
        {/* The same height either way, so that the photo does not jump. */}
        <View style={{ height: 88, justifyContent: 'center', gap: 10 }}>
          {brush ? (
            <>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 20 }}>
                <View style={{ width: 5, height: 5, borderRadius: 3, backgroundColor: C.soft }} />
                <Slider label="Brush size" value={place} min={0} max={1} text={`${Math.round(place * 100)} percent`} onChange={setPlace} onHold={setSizing} />
                <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: C.soft }} />
              </View>
              <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8 }}>
                <Chip label="Hard edge" on={!soft} onPress={() => setSoft(false)} />
                <Chip label="Soft edge" on={soft} onPress={() => setSoft(true)} />
              </View>
            </>
          ) : <Txt size={13} color={C.soft} style={{ textAlign: 'center' }}>Zoom and move with two fingers.</Txt>}
        </View>
        <Button disabled={!state.steps || !!state.busy || saving} label={saving ? 'Saving…' : 'Done'} onPress={save} />
      </View>
    </View>
  );
}

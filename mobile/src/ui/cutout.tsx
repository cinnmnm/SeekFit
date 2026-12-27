import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { useEffect, useRef, useState, type ComponentType, type Ref, type RefObject } from 'react';
import { ActivityIndicator, Alert, Modal, View, type ViewStyle } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { showError } from '../data/store.tsx';
import { Button, C, Chip, Header, IconButton, Txt, useBottomInset } from './kit.tsx';

type State = { busy: 'opening' | 'finding' | ''; ready: boolean; steps: number; /** Since it was opened. */ changed: boolean };
type Editor = { undo: () => Promise<void>; save: (ratio: number) => Promise<{ uri: string; work: string }> };
type NativeProps = {
  ref: Ref<Editor>; style: ViewStyle; uri: string; work: string | null; brush: boolean; keep: boolean; brushSize: number;
  onChange: (e: { nativeEvent: State }) => void; onProblem: (e: { nativeEvent: { message: string } }) => void;
};

/** Expo Go does not contain it. */
export const canCutOut = !!requireOptionalNativeModule('SeekFitCutout');
const Canvas = canCutOut ? requireNativeView('SeekFitCutout') as ComponentType<NativeProps> : null;

type Props = { uri: string; /** Earlier work on this photo, to go on from there. */ work: string | null; /** Width / height of the gallery tile. */ ratio: number; onClose: () => void; onDone: (uri: string, work: string) => void };

export function CutoutScreen({ open, ...p }: Props & { open: boolean }) {
  /** Android's back gesture asks the same question as the arrow. */
  const leave = useRef(p.onClose);
  return (
    <Modal visible={open} animationType="slide" onRequestClose={() => leave.current()} statusBarTranslucent navigationBarTranslucent>
      <SafeAreaProvider>{open && Canvas && <Cutout {...p} back={leave} />}</SafeAreaProvider>
    </Modal>
  );
}

const SIZES = { Small: 14, Medium: 32, Large: 64 };
const HINTS = {
  tapKeep: 'Tap what you want to keep, and any missing parts.',
  tapRemove: 'Tap anything that does not belong to it.',
  brushKeep: 'Paint over what should come back.',
  brushRemove: 'Paint over what should go away.',
};

function Cutout({ uri, work, ratio, onClose, onDone, back }: Props & { back: RefObject<() => void> }) {
  const bottom = useBottomInset();
  const editor = useRef<Editor>(null);
  const [state, setState] = useState<State>({ busy: 'opening', ready: false, steps: 0, changed: false });
  const [brush, setBrush] = useState(false);
  const [keep, setKeep] = useState(true);
  const [size, setSize] = useState<keyof typeof SIZES>('Medium');
  const [saving, setSaving] = useState(false);

  const save = async () => {
    setSaving(true);
    try { const r = await editor.current!.save(ratio); onDone(r.uri, r.work); } catch (e) { showError(e); setSaving(false); }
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
        <NativeCanvas ref={editor} style={{ flex: 1 }} uri={uri} work={work} brush={brush} keep={keep} brushSize={SIZES[size]}
          onChange={(e) => setState(e.nativeEvent)}
          onProblem={() => { setBrush(true); setKeep(false); showError(new Error('Finding clothes by tapping did not work for this photo. You can still use the brush.')); }} />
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
        <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 8, minHeight: 40, alignItems: 'center' }}>
          {brush ? (Object.keys(SIZES) as (keyof typeof SIZES)[]).map((s) => <Chip key={s} label={s} on={size === s} onPress={() => setSize(s)} />) : <Txt size={13} color={C.soft}>Zoom and move with two fingers.</Txt>}
        </View>
        <Button disabled={!state.steps || !!state.busy || saving} label={saving ? 'Saving…' : 'Done'} onPress={save} />
      </View>
    </View>
  );
}

import { requireNativeView, requireOptionalNativeModule } from 'expo';
import { useMemo, useState, type ComponentType } from 'react';
import { ActivityIndicator, Modal, Pressable, View, type ViewStyle } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { showError } from '../data/store.tsx';
import { ADJUSTMENTS, isUnchanged, recipe, unchanged, type Adjustment, type Colours } from '../lib/adjust.ts';
import { Button, C, Header, IconButton, Txt, useBottomInset } from './kit.tsx';
import { Slider } from './slider.tsx';

const native = requireOptionalNativeModule<{ adjust?: (uri: string, recipe: number[]) => Promise<string> }>('SeekFitCutout');
/** Expo Go does not contain it. */
export const canAdjust = !!native?.adjust;
type NativeProps = { style: ViewStyle; uri: string; recipe: number[]; onReady: () => void; onProblem: (e: { nativeEvent: { message: string } }) => void };
const Preview = canAdjust ? requireNativeView('SeekFitCutout', 'AdjustView') as ComponentType<NativeProps> : null;

/** Makes a copy of the photo with other colours. */
export const adjustPhoto = (uri: string, colours: Colours) => native!.adjust!(uri, recipe(colours));

type Props = { uri: string; colours: Colours; onClose: () => void; /** Rejects if it did not work. */ onDone: (c: Colours) => Promise<void> };

export const AdjustScreen = ({ open, ...p }: Props & { open: boolean }) => (
  <Modal visible={open} animationType="slide" onRequestClose={p.onClose} statusBarTranslucent navigationBarTranslucent>
    <SafeAreaProvider>{open && Preview && <Adjust {...p} />}</SafeAreaProvider>
  </Modal>
);

function Adjust({ uri, colours, onClose, onDone }: Props) {
  const bottom = useBottomInset();
  const [now, setNow] = useState(colours);
  const [ready, setReady] = useState(false);
  const [original, setOriginal] = useState(false);
  const [saving, setSaving] = useState(false);
  const values = useMemo(() => recipe(original ? unchanged : now), [original, now]);
  const PhotoView = Preview!;
  const save = async () => {
    setSaving(true);
    try { await onDone(now); } catch (e) { showError(e); setSaving(false); }
  };
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      <Header title="Adjust colours" onBack={onClose} right={<IconButton name="restore" label="Reset all" color={isUnchanged(now) ? C.faint : C.ink} onPress={() => setNow(unchanged)} />} />
      <Pressable accessibilityLabel="Photo. Hold to see it without changes." onPressIn={() => setOriginal(true)} onPressOut={() => setOriginal(false)} style={{ flex: 1, marginHorizontal: 20 }}>
        <PhotoView style={{ flex: 1 }} uri={uri} recipe={values} onReady={() => setReady(true)} onProblem={(e) => { showError(new Error(e.nativeEvent.message)); onClose(); }} />
        {!ready && <ActivityIndicator pointerEvents="none" color={C.accent} size="large" style={{ position: 'absolute', alignSelf: 'center', top: '45%' }} />}
      </Pressable>
      <View style={{ paddingHorizontal: 20, paddingTop: 10, paddingBottom: bottom + 14 }}>
        <Txt size={13} color={C.soft} style={{ textAlign: 'center', marginBottom: 6 }}>Hold the photo to compare. Tap a number to reset it.</Txt>
        {(Object.keys(ADJUSTMENTS) as Adjustment[]).map((k) => (
          <View key={k} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Txt size={14} style={{ width: 82 }}>{ADJUSTMENTS[k]}</Txt>
            <Slider label={ADJUSTMENTS[k]} value={now[k]} min={-100} max={100} from={0} onChange={(v) => setNow((c) => ({ ...c, [k]: Math.round(v) }))} />
            <Pressable accessibilityRole="button" accessibilityLabel={`Reset ${ADJUSTMENTS[k].toLowerCase()}`} hitSlop={6} onPress={() => setNow((c) => ({ ...c, [k]: 0 }))} style={{ width: 40 }}>
              <Txt size={14} color={now[k] ? C.ink : C.faint} style={{ textAlign: 'right' }}>{now[k] > 0 ? `+${now[k]}` : now[k]}</Txt>
            </Pressable>
          </View>
        ))}
        <Button style={{ marginTop: 10 }} disabled={!ready || saving} label={saving ? 'Saving…' : 'Done'} onPress={save} />
      </View>
    </View>
  );
}

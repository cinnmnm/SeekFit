import { useRef, useState } from 'react';
import { StyleSheet, View, type GestureResponderEvent } from 'react-native';
import { C } from './kit.tsx';

type Props = {
  label: string; value: number; min: number; max: number; onChange: (v: number) => void;
  /** Where the coloured part of the line starts. */
  from?: number;
  /** What is read out loud instead of the number. */
  text?: string;
  onHold?: (held: boolean) => void;
};
const KNOB = 24;

/** Follows the finger from where the knob is, so touching the line does not make the value jump far. */
export function Slider({ label, value, min, max, onChange, from = min, text, onHold }: Props) {
  const [width, setWidth] = useState(1);
  const start = useRef({ x: 0, value: 0 });
  const line = Math.max(1, width - KNOB);
  const part = (v: number) => (v - min) / (max - min);
  const put = (v: number) => onChange(Math.min(max, Math.max(min, v)));
  const grab = (e: GestureResponderEvent) => {
    const at = min + ((e.nativeEvent.locationX - KNOB / 2) / line) * (max - min);
    const near = Math.abs(part(at) - part(value)) * line < KNOB;
    start.current = { x: e.nativeEvent.pageX, value: near ? value : Math.min(max, Math.max(min, at)) };
    onHold?.(true);
    if (!near) put(at);
  };
  const a = part(Math.min(from, value)) * line, b = part(Math.max(from, value)) * line;
  const step = (max - min) / 20;
  return (
    <View accessible accessibilityRole="adjustable" accessibilityLabel={label} accessibilityValue={text ? { text } : { min, max, now: Math.round(value) }}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]} onAccessibilityAction={(e) => put(value + (e.nativeEvent.actionName === 'increment' ? step : -step))}
      style={S.area} onLayout={(e) => setWidth(e.nativeEvent.layout.width)}
      onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false} onResponderGrant={grab}
      onResponderMove={(e) => put(start.current.value + ((e.nativeEvent.pageX - start.current.x) / line) * (max - min))}
      onResponderRelease={() => onHold?.(false)} onResponderTerminate={() => onHold?.(false)}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>
        <View style={S.line} />
        <View style={[S.line, { left: KNOB / 2 + a, right: undefined, width: b - a, backgroundColor: C.accent }]} />
        <View style={[S.knob, { left: part(value) * line }]} />
      </View>
    </View>
  );
}

const S = StyleSheet.create({
  area: { flex: 1, height: 36 },
  line: { position: 'absolute', left: KNOB / 2, right: KNOB / 2, top: 16, height: 4, borderRadius: 2, backgroundColor: C.line },
  knob: { position: 'absolute', top: 6, width: KNOB, height: KNOB, borderRadius: KNOB / 2, backgroundColor: '#fff', borderWidth: 2, borderColor: C.accent, elevation: 2 },
});

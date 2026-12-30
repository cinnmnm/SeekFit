import { Image } from 'expo-image';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import { useEffect, useState, type ReactNode } from 'react';
import { ActivityIndicator, StyleSheet, View, type GestureResponderEvent, type ViewStyle } from 'react-native';
import { useColors } from '../data/store.tsx';
import { COLORS } from '../lib/catalog.ts';
import { hexToHsv, hsvToHex, parseHex, rgbToHex, type Hsv } from '../lib/color.ts';
import { decodePng, pixelAt, type Pixels } from '../lib/png.ts';
import { Button, C, Chip, Chips, Field, Input, Sheet, Txt } from './kit.tsx';

const START = '#7b2d4b';

/** An area where a finger can be dragged. Reports the position as 0–1 in both directions. */
function DragArea({ onMove, style, children, label }: { onMove: (x: number, y: number) => void; style: ViewStyle; children: ReactNode; label: string }) {
  const [size, setSize] = useState({ width: 1, height: 1 });
  const move = (e: GestureResponderEvent) => {
    const part = (n: number, all: number) => Math.min(1, Math.max(0, n / all));
    onMove(part(e.nativeEvent.locationX, size.width), part(e.nativeEvent.locationY, size.height));
  };
  return (
    <View accessibilityLabel={label} hitSlop={8} style={style} onLayout={(e) => setSize(e.nativeEvent.layout)}
      onStartShouldSetResponder={() => true} onResponderTerminationRequest={() => false} onResponderGrant={(e) => { move(e); return true; }} onResponderMove={move}>
      <View pointerEvents="none" style={StyleSheet.absoluteFill}>{children}</View>
    </View>
  );
}

const Knob = ({ x, y, color }: { x: number; y: number; color: string }) => (
  <View style={[S.knob, { left: `${x * 100}%`, top: `${y * 100}%`, backgroundColor: color }]} />
);

function Picker({ hsv, onChange }: { hsv: Hsv; onChange: (c: Hsv) => void }) {
  const hue = hsvToHex({ h: hsv.h, s: 1, v: 1 });
  return (
    <View style={{ gap: 18 }}>
      <DragArea label="Shade" style={{ height: 190 }} onMove={(s, y) => onChange({ ...hsv, s, v: 1 - y })}>
        <View style={[StyleSheet.absoluteFill, S.round, { backgroundColor: hue }]}>
          <View style={[StyleSheet.absoluteFill, { backgroundImage: 'linear-gradient(to right, #ffffff, #ffffff00)' }]} />
          <View style={[StyleSheet.absoluteFill, { backgroundImage: 'linear-gradient(to top, #000000, #00000000)' }]} />
        </View>
        <Knob x={hsv.s} y={1 - hsv.v} color={hsvToHex(hsv)} />
      </DragArea>
      <DragArea label="Hue" style={{ height: 30 }} onMove={(x) => onChange({ ...hsv, h: Math.min(359.9, x * 360) })}>
        <View style={[StyleSheet.absoluteFill, S.round, { backgroundImage: 'linear-gradient(to right, #f00, #ff0, #0f0, #0ff, #00f, #f0f, #f00)' }]} />
        <Knob x={hsv.h / 360} y={0.5} color={hue} />
      </DragArea>
    </View>
  );
}

function FromPhoto({ uri, onPick }: { uri: string; onPick: (hex: string) => void }) {
  const [pixels, setPixels] = useState<Pixels | 'failed' | null>(null);
  const [point, setPoint] = useState<{ x: number; y: number; hex: string } | null>(null);
  useEffect(() => {
    let live = true;
    // A small copy is quick to read, and it evens out camera noise.
    (async () => {
      const full = await ImageManipulator.manipulate(uri).renderAsync();
      const small = await ImageManipulator.manipulate(full).resize(full.width > full.height ? { width: 240 } : { height: 240 }).renderAsync();
      const { base64 } = await small.saveAsync({ format: SaveFormat.PNG, base64: true });
      return decodePng(Uint8Array.from(atob(base64!), (c) => c.charCodeAt(0)));
    })().then((p) => live && setPixels(p), () => live && setPixels('failed'));
    return () => { live = false; };
  }, [uri]);
  if (pixels === 'failed') return <Txt color={C.soft}>This photo could not be read. Please use the picker or a hex value.</Txt>;
  if (!pixels) return <ActivityIndicator color={C.accent} style={{ height: 300 }} />;
  const ratio = pixels.width / pixels.height;
  return (
    <View style={{ gap: 10 }}>
      <Txt size={14} color={C.soft}>Touch the photo and drag to the colour you want.</Txt>
      <DragArea label="Photo" style={{ alignSelf: 'center', aspectRatio: ratio, ...(ratio > 1 ? { width: '100%' } : { height: 320 }) }}
        onMove={(x, y) => { const at = pixelAt(pixels, x, y); if (!at) return; const hex = rgbToHex(...at); setPoint({ x, y, hex }); onPick(hex); }}>
        <Image source={{ uri }} contentFit="fill" style={StyleSheet.absoluteFill} />
        {point && <Knob {...point} color={point.hex} />}
        {/* The finger hides the spot, so the colour is also shown above it. */}
        {point && <View style={[S.loupe, { left: `${point.x * 100}%`, top: `${point.y * 100}%`, backgroundColor: point.hex }]} />}
      </DragArea>
    </View>
  );
}

function ColorForm({ photo, onDone }: { photo: string | null; onDone: (name?: string) => void }) {
  const { custom, save, remove } = useColors();
  const [tab, setTab] = useState(photo ? 'From photo' : 'Picker');
  const [hsv, setHsv] = useState(hexToHsv(START));
  const [text, setText] = useState(START);
  const [name, setName] = useState('');
  const [editing, setEditing] = useState<string | null>(null);

  const hex = parseHex(text);
  const pick = (h: string) => { setText(h); setHsv(hexToHsv(h)); };
  const finalName = editing ?? (name.trim() || (hex ?? ''));
  const taken = !editing && [...Object.keys(COLORS), ...Object.keys(custom)].some((n) => n.toLowerCase() === finalName.toLowerCase());
  const submit = async () => { if (hex && await save(finalName, hex)) { if (editing) setEditing(null); else onDone(finalName); } };
  const mine = Object.keys(custom);
  return (
    <>
      {photo && <Chips single options={['From photo', 'Picker']} value={[tab]} onChange={([v]) => v && setTab(v)} />}
      {tab === 'Picker' ? <Picker hsv={hsv} onChange={(c) => { setHsv(c); setText(hsvToHex(c)); }} /> : <FromPhoto uri={photo!} onPick={pick} />}
      <View style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-end' }}>
        <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: hex ?? C.tile, borderWidth: 1, borderColor: C.line }} />
        <View style={{ width: 120 }}><Field label="Hex"><Input accessibilityLabel="Hex value" value={text} autoCapitalize="none" autoCorrect={false} maxLength={9} style={!hex && { borderColor: C.danger }}
          onChangeText={(t) => { setText(t); const h = parseHex(t); if (h) setHsv(hexToHsv(h)); }} /></Field></View>
        <View style={{ flex: 1 }}><Field label="Name"><Input accessibilityLabel="Colour name" value={editing ?? name} editable={!editing} onChangeText={setName} placeholder="Burgundy" maxLength={30} /></Field></View>
      </View>
      <Button disabled={!hex || taken} label={!hex ? 'Check the hex value' : taken ? 'This name is already used' : editing ? `Save ${editing}` : 'Add colour'} onPress={submit} />
      {editing && (
        <View style={{ flexDirection: 'row', gap: 10 }}>
          <Button style={{ flex: 1 }} kind="plain" label="Cancel" onPress={() => setEditing(null)} />
          <Button style={{ flex: 1 }} kind="danger" label="Remove" onPress={async () => { if (await remove(editing)) setEditing(null); }} />
        </View>
      )}
      {!!mine.length && !editing && (
        <Field label="Your colours" hint="tap one to change it">
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>{mine.map((n) => <Chip key={n} label={n} dot={custom[n]} onPress={() => { setEditing(n); setTab('Picker'); pick(custom[n]); }} />)}</View>
        </Field>
      )}
    </>
  );
}

export function ColorField({ value, onChange, photo }: { value: string[]; onChange: (v: string[]) => void; photo: string | null }) {
  const { colors } = useColors();
  const [open, setOpen] = useState(false);
  return (
    <Field label="Colour">
      <Chips options={Object.keys(colors)} dots={colors} value={value} onChange={onChange} />
      <View style={{ flexDirection: 'row' }}><Chip label="+ Your own colour" onPress={() => setOpen(true)} /></View>
      <Sheet open={open} onClose={() => setOpen(false)} title="Your own colour">
        <ColorForm photo={photo} onDone={(name) => { setOpen(false); if (name) onChange([...value, name]); }} />
      </Sheet>
    </Field>
  );
}

const S = StyleSheet.create({
  round: { borderRadius: 14, overflow: 'hidden' },
  knob: { position: 'absolute', width: 26, height: 26, marginLeft: -13, marginTop: -13, borderRadius: 13, borderWidth: 3, borderColor: '#fff', elevation: 3 },
  loupe: { position: 'absolute', width: 56, height: 56, marginLeft: -28, marginTop: -88, borderRadius: 28, borderWidth: 3, borderColor: '#fff', elevation: 4 },
});

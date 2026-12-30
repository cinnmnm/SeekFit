import { MaterialCommunityIcons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type StyleProp, type TextProps, type TextStyle, type ViewStyle } from 'react-native';
import Animated, { Easing, runOnJS, useAnimatedStyle, useSharedValue, withTiming } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useStore } from '../data/store.tsx';
import { photoUri, type Size } from '../lib/photos.ts';
import { fitLayout, heightOf, OUTFIT_SHAPE, PIECE_SHAPE } from '../lib/canvas.ts';
import type { Outfit, Piece } from '../lib/types.ts';

export const C = { bg: '#F7F6F3', card: '#FFFFFF', tile: '#EFEDE8', ink: '#172226', soft: '#667075', faint: '#A3AAAC', line: '#E2DFD8', accent: '#7B2D4B', accentSoft: '#F3E4EA', danger: '#B3261E' };
export const serif = 'Fraunces_600SemiBold';
const sans = { 400: 'Inter_400Regular', 500: 'Inter_500Medium', 600: 'Inter_600SemiBold' } as const;

export type IconName = ComponentProps<typeof MaterialCommunityIcons>['name'];
export const Icon = ({ name, size = 22, color = C.ink }: { name: IconName; size?: number; color?: string }) => <MaterialCommunityIcons name={name} size={size} color={color} />;

export function Txt({ w = 400, size = 15, color = C.ink, style, ...p }: TextProps & { w?: 400 | 500 | 600; size?: number; color?: string }) {
  return <Text {...p} style={[{ fontFamily: sans[w], fontSize: size, lineHeight: size * 1.4, color }, style]} />;
}
export const Title = ({ children, size = 28, style }: { children: ReactNode; size?: number; style?: StyleProp<TextStyle> }) => (
  <Text accessibilityRole="header" style={[{ fontFamily: serif, fontSize: size, lineHeight: size * 1.2, color: C.ink }, style]}>{children}</Text>
);

/** The shape of phone camera photos (3:4, the Galaxy A56 default), so they fill their frame exactly. */
export const RATIO = PIECE_SHAPE;

/** The shape of outfit miniatures: tall, like a photo of a standing person. */
export const OUTFIT_RATIO = OUTFIT_SHAPE;

/** Shows the whole photo. One with another shape gets a margin, unless it is told to fill its frame. */
export const Photo = ({ id, size = 'thumb', style, fill }: { id: string | null; size?: Size; style?: any; fill?: boolean }) =>
  id ? <Image source={{ uri: photoUri(id, size) }} style={[{ backgroundColor: C.tile }, style]} contentFit={fill ? 'cover' : 'contain'} transition={120} recyclingKey={id} />
    : <View style={[{ backgroundColor: C.tile, alignItems: 'center', justifyContent: 'center' }, style]}><Icon name="hanger" color={C.faint} size={28} /></View>;

/** Where a piece lies on the canvas. */
export const pieceStyle = (p: Piece): ViewStyle => ({
  position: 'absolute', left: `${(p.x - p.w / 2) * 100}%`, top: `${(p.y - heightOf(p.w) / 2) * 100}%`, width: `${p.w * 100}%`, aspectRatio: RATIO, transform: [{ rotate: `${p.r}deg` }],
});

/** The outfit's own photo, its arrangement on the canvas, or a collage of its clothes. In a tall frame the photo fills it and the clothes are stacked. */
export function Cover({ outfit, style, size = 'thumb', tall, back = C.tile }: { outfit: Outfit; style?: any; size?: Size; tall?: boolean; /** The colour around the clothes, also where the background of a photo was removed. */ back?: string }) {
  const { clothingById } = useStore();
  if (outfit.photoId) return <Photo id={outfit.photoId} size={size} style={[{ backgroundColor: back }, style]} fill={tall} />;
  if (outfit.layout) {
    const clothes = outfit.clothingIds.map((id) => clothingById.get(id)).filter((c) => !!c?.photoId).map((c) => c!);
    if (clothes.length) return (
      <View style={[{ backgroundColor: back, alignItems: 'center', overflow: 'hidden' }, style]}>
        <View style={{ height: '100%', aspectRatio: OUTFIT_RATIO }}>
          {fitLayout(outfit.layout, clothes).map((p) => <Photo key={p.id} id={clothingById.get(p.id)!.photoId} size={size} style={[pieceStyle(p), { backgroundColor: 'transparent' }]} />)}
        </View>
      </View>
    );
  }
  const pieces = outfit.clothingIds.map((id) => clothingById.get(id)).filter((c) => c?.photoId).slice(0, 4);
  const n = pieces.length;
  if (!n) return <Photo id={null} style={style} />;
  const width = (i: number) => (n === 1 || (n === 3 && i === 2) || (tall && n < 4) ? '100%' : '50%');
  const height = tall && n < 4 ? `${100 / n}%` as const : n > 2 ? '50%' : '100%';
  return (
    <View style={[{ backgroundColor: back, flexDirection: 'row', flexWrap: 'wrap', overflow: 'hidden' }, style]}>
      {pieces.map((c, i) => <Photo key={c!.id} id={c!.photoId} style={{ width: width(i), height, backgroundColor: back, borderWidth: StyleSheet.hairlineWidth, borderColor: C.bg }} />)}
    </View>
  );
}

export function Button({ label, onPress, kind = 'primary', icon, disabled, style }: { label: string; onPress: () => void; kind?: 'primary' | 'plain' | 'danger'; icon?: IconName; disabled?: boolean; style?: StyleProp<ViewStyle> }) {
  const fg = kind === 'primary' ? '#fff' : kind === 'danger' ? C.danger : C.ink;
  return (
    <Pressable accessibilityRole="button" accessibilityState={{ disabled }} disabled={disabled} onPress={onPress}
      style={({ pressed }) => [S.button, kind === 'primary' ? { backgroundColor: C.ink } : { borderWidth: 1, borderColor: C.line, backgroundColor: C.card }, (pressed || disabled) && { opacity: 0.55 }, style]}>
      {icon && <Icon name={icon} size={19} color={fg} />}
      <Txt w={600} color={fg}>{label}</Txt>
    </Pressable>
  );
}

export const IconButton = ({ name, label, onPress, color, badge }: { name: IconName; label: string; onPress: () => void; color?: string; badge?: number }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} hitSlop={4} style={({ pressed }) => [S.iconButton, pressed && { opacity: 0.5 }]}>
    <Icon name={name} color={color} />
    {!!badge && <View style={S.badge}><Txt size={10} w={600} color="#fff" style={{ lineHeight: 13 }}>{badge}</Txt></View>}
  </Pressable>
);

export const Chip = ({ label, on, onPress, dot }: { label: string; on?: boolean; onPress?: () => void; dot?: string }) => (
  <Pressable accessibilityRole="button" accessibilityState={{ selected: !!on }} onPress={onPress} disabled={!onPress} style={[S.chip, on && { backgroundColor: C.ink, borderColor: C.ink }]}>
    {dot && <View style={{ width: 14, height: 14, borderRadius: 7, backgroundColor: dot, borderWidth: 1, borderColor: on ? '#ffffff66' : C.line }} />}
    <Txt size={14} w={500} color={on ? '#fff' : C.ink}>{label}</Txt>
  </Pressable>
);

export const toggle = <T,>(list: T[], v: T) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

/** Choice chips. With onAdd, the person can also type a value of their own. */
export function Chips({ options, value, onChange, single, dots, hints, own }: {
  options: string[]; value: string[]; onChange: (v: string[]) => void; single?: boolean; dots?: Record<string, string>; hints?: Record<string, string>; own?: string;
}) {
  const [text, setText] = useState<string | null>(null);
  const all = [...options, ...value.filter((v) => v && !options.includes(v))];
  const add = () => {
    const v = text?.trim();
    if (v) {
      const same = all.find((o) => o.toLowerCase() === v.toLowerCase()) ?? v;
      onChange(single ? [same] : value.includes(same) ? value : [...value, same]);
    }
    setText(null);
  };
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {all.map((o) => (
        <Chip key={o} label={hints?.[o] ? `${o} ${hints[o]}` : o} dot={dots?.[o]} on={value.includes(o)} onPress={() => onChange(single ? (value.includes(o) ? [] : [o]) : toggle(value, o))} />
      ))}
      {own && (text === null
        ? <Chip label={`+ ${own}`} onPress={() => setText('')} />
        : <TextInput autoFocus value={text} onChangeText={setText} onSubmitEditing={add} onBlur={add} placeholder={own} placeholderTextColor={C.faint} maxLength={30} style={[S.chip, S.chipInput]} />)}
    </View>
  );
}

export const Field = ({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) => (
  <View style={{ gap: 9 }}>
    <View style={{ flexDirection: 'row', gap: 6 }}><Txt w={600}>{label}</Txt>{hint && <Txt color={C.soft}>{hint}</Txt>}</View>
    {children}
  </View>
);
export const Input = (p: ComponentProps<typeof TextInput>) => <TextInput placeholderTextColor={C.faint} {...p} style={[S.input, p.multiline && { minHeight: 84, textAlignVertical: 'top' }, p.style]} />;

/** The bottom inset for use inside KeyboardAvoidingView. With the keyboard open, Android counts it as part of the inset, which would make room for it twice. */
export const useBottomInset = () => { const { bottom } = useSafeAreaInsets(); return bottom > 100 ? 0 : bottom; };

/** The background fades while the panel slides. The system's own slide would move both together. */
export function Sheet({ open, onClose, title, children, footer }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode }) {
  const bottom = useBottomInset();
  const [shown, setShown] = useState(open);
  if (open && !shown) setShown(true);
  const progress = useSharedValue(0);
  useEffect(() => {
    progress.value = withTiming(open ? 1 : 0, { duration: open ? 280 : 200, easing: Easing.out(Easing.cubic) }, (finished) => {
      if (finished && !open) runOnJS(setShown)(false);
    });
  }, [open, progress]);
  const dim = useAnimatedStyle(() => ({ opacity: progress.value }));
  const slide = useAnimatedStyle(() => ({ transform: [{ translateY: `${(1 - progress.value) * 100}%` }] }));
  return (
    <Modal visible={shown} transparent animationType="none" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: '#17222680' }, dim]}><Pressable accessibilityLabel="Close" style={{ flex: 1 }} onPress={onClose} /></Animated.View>
        <Animated.View style={[S.sheet, { paddingBottom: bottom + 14 }, slide]}>
          <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingLeft: 20, paddingRight: 8 }}>
            <Title size={21}>{title}</Title><IconButton name="close" label="Close" onPress={onClose} />
          </View>
          <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingTop: 8, gap: 22 }}>{children}</ScrollView>
          {footer && <View style={{ paddingHorizontal: 20, paddingTop: 10, flexDirection: 'row', gap: 10 }}>{footer}</View>}
        </Animated.View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export const Empty = ({ icon, title, text, action }: { icon: IconName; title: string; text: string; action?: ReactNode }) => (
  <View style={{ alignItems: 'center', paddingHorizontal: 36, paddingVertical: 44, gap: 10 }}>
    <View style={S.emptyIcon}><Icon name={icon} size={34} color={C.accent} /></View>
    <Title size={21} style={{ textAlign: 'center' }}>{title}</Title>
    <Txt color={C.soft} style={{ textAlign: 'center', marginBottom: 8 }}>{text}</Txt>
    {action}
  </View>
);

export function Header({ title, onBack, right }: { title: string; onBack: () => void; right?: ReactNode }) {
  const { top } = useSafeAreaInsets();
  return (
    <View style={{ paddingTop: top, backgroundColor: C.bg, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 6, minHeight: top + 54 }}>
      <IconButton name="arrow-left" label="Back" onPress={onBack} />
      <Title size={20} style={{ flex: 1, marginLeft: 4 }}>{title}</Title>
      {right}
    </View>
  );
}

export function ToastBar() {
  const { toast, showToast } = useStore();
  const { bottom } = useSafeAreaInsets();
  if (!toast) return null;
  return (
    <View accessibilityLiveRegion="polite" style={[S.toast, { bottom: bottom + 74 }]}>
      <Txt color="#fff" style={{ flex: 1 }}>{toast.text}</Txt>
      {toast.undo && <Pressable accessibilityRole="button" hitSlop={12} onPress={() => { toast.undo!(); showToast(null); }}><Txt w={600} color="#F0B7CB">Undo</Txt></Pressable>}
    </View>
  );
}

/** A highlighted remark. */
export const Note = ({ icon, children }: { icon: IconName; children: ReactNode }) => (
  <View style={{ flexDirection: 'row', gap: 12, backgroundColor: C.accentSoft, borderRadius: 14, padding: 14 }}><Icon name={icon} color={C.accent} /><Txt size={14} style={{ flex: 1 }}>{children}</Txt></View>
);

const S = StyleSheet.create({
  button: { minHeight: 48, borderRadius: 24, paddingHorizontal: 22, flexDirection: 'row', gap: 8, alignItems: 'center', justifyContent: 'center' },
  iconButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  badge: { position: 'absolute', top: 4, right: 3, minWidth: 16, height: 16, borderRadius: 8, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 3 },
  chip: { minHeight: 38, borderRadius: 19, paddingHorizontal: 14, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, flexDirection: 'row', alignItems: 'center', gap: 7 },
  chipInput: { minWidth: 120, fontFamily: sans[500], fontSize: 14, color: C.ink, borderColor: C.ink, paddingVertical: 0 },
  input: { minHeight: 48, borderRadius: 12, borderWidth: 1, borderColor: C.line, backgroundColor: C.card, paddingHorizontal: 14, paddingVertical: 11, fontFamily: sans[400], fontSize: 16, color: C.ink },
  sheet: { backgroundColor: C.bg, borderTopLeftRadius: 24, borderTopRightRadius: 24, paddingTop: 14, maxHeight: '86%' },
  emptyIcon: { width: 72, height: 72, borderRadius: 36, backgroundColor: C.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  toast: { position: 'absolute', left: 16, right: 16, backgroundColor: C.ink, borderRadius: 14, paddingHorizontal: 18, paddingVertical: 14, flexDirection: 'row', gap: 14, elevation: 6 },
});

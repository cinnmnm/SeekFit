import { Image } from 'expo-image';
import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { CARE } from '../lib/care.ts';
import { C, Icon, toggle, Txt } from './kit.tsx';

const ALL = CARE.flatMap((g) => g.items);

export const CareList = ({ value }: { value: string[] }) => (
  <View style={{ gap: 8 }}>
    {ALL.filter((i) => value.includes(i.label)).map((i) => <View key={i.label} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}><Image source={i.image} contentFit="contain" style={{ width: 32, height: 28 }} /><Txt>{i.label}</Txt></View>)}
  </View>
);

export function CarePicker({ value, onChange }: { value: string[]; onChange: (v: string[]) => void }) {
  const [open, setOpen] = useState(false);
  return (
    <View style={{ gap: 14 }}>
      <Pressable accessibilityRole="button" accessibilityState={{ expanded: open }} onPress={() => setOpen(!open)} style={{ flexDirection: 'row', alignItems: 'center', minHeight: 44 }}>
        <Txt w={600} style={{ flex: 1 }}>Care symbols{value.length ? ` (${value.length})` : ''}</Txt><Icon name={open ? 'chevron-up' : 'chevron-down'} />
      </Pressable>
      {open && CARE.map((g) => (
        <View key={g.group} style={{ gap: 6 }}>
          <Txt size={14} color={C.soft}>{g.group}</Txt>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
            {g.items.map((i) => {
              const on = value.includes(i.label);
              return (
                <Pressable key={i.label} accessibilityRole="button" accessibilityLabel={i.label} accessibilityState={{ selected: on }} onPress={() => onChange(toggle(value, i.label))}
                  style={{ width: 54, height: 52, borderRadius: 12, alignItems: 'center', justifyContent: 'center', borderWidth: on ? 2 : 1, borderColor: on ? C.accent : C.line, backgroundColor: on ? C.accentSoft : C.card }}>
                  <Image source={i.image} contentFit="contain" style={{ width: 36, height: 32 }} />
                </Pressable>
              );
            })}
          </View>
        </View>
      ))}
    </View>
  );
}

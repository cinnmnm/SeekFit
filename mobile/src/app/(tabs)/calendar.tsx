import { router } from 'expo-router';
import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDays, useSetting, useStore } from '../../data/store.tsx';
import { fromDay, longDay, monthGrid, monthTitle, today, type Day } from '../../lib/dates.ts';
import { describe } from '../../lib/weather.ts';
import { C, Cover, Icon, IconButton, Title, Txt, type IconName } from '../../ui/kit.tsx';

export default function CalendarTab() {
  const { top } = useSafeAreaInsets();
  const now = today();
  const [m, setM] = useState(() => { const d = fromDay(now); return { y: d.getFullYear(), m: d.getMonth() }; });
  const move = (n: number) => setM(({ y, m }) => { const d = new Date(y, m + n, 1, 12); return { y: d.getFullYear(), m: d.getMonth() }; });
  const weeks = monthGrid(m.y, m.m);
  const days = weeks.flat().filter((d): d is Day => !!d);
  const { entries, weather } = useDays(days[0], days[days.length - 1]);
  const { outfitById } = useStore();
  const [place] = useSetting('place', '');
  const showsToday = days.includes(now);
  return (
    <ScrollView contentContainerStyle={{ paddingTop: top + 6, paddingBottom: 40 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6, minHeight: 60 }}>
        <Title size={26} style={{ flex: 1 }}>{monthTitle(m.y, m.m)}</Title>
        {!showsToday && <Pressable accessibilityRole="button" hitSlop={10} onPress={() => { const d = fromDay(now); setM({ y: d.getFullYear(), m: d.getMonth() }); }}><Txt w={600} color={C.accent}>Today</Txt></Pressable>}
        <IconButton name="chevron-left" label="Previous month" onPress={() => move(-1)} />
        <IconButton name="chevron-right" label="Next month" onPress={() => move(1)} />
      </View>
      {!place && (
        <Pressable accessibilityRole="button" onPress={() => router.push('/place')} style={S.hint}>
          <Icon name="weather-partly-cloudy" color={C.accent} /><Txt style={{ flex: 1 }}>Choose your city to see the weather here.</Txt><Icon name="chevron-right" color={C.accent} />
        </Pressable>
      )}
      <View style={{ paddingHorizontal: 8 }}>
        <View style={{ flexDirection: 'row' }}>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <Txt key={d} size={12} color={C.soft} style={{ flex: 1, textAlign: 'center', paddingBottom: 6 }}>{d}</Txt>)}</View>
        {weeks.map((week, i) => (
          <View key={i} style={{ flexDirection: 'row' }}>
            {week.map((d, j) => {
              if (!d) return <View key={j} style={{ flex: 1 }} />;
              const list = (entries.get(d) ?? []).map((e) => outfitById.get(e.outfitId)).filter((o) => !!o);
              const w = weather.get(d);
              const isToday = d === now;
              return (
                <Pressable key={j} accessibilityRole="button" onPress={() => router.push(`/day/${d}`)}
                  accessibilityLabel={[longDay(d), w && `${describe(w.code).label}, ${Math.round(w.tMax)} degrees`, list.length ? `${list.length} outfit${list.length > 1 ? 's' : ''}` : 'no outfit'].filter(Boolean).join(', ')}
                  style={{ flex: 1, padding: 2 }}>
                  <View style={[S.cell, isToday && { borderColor: C.accent, borderWidth: 2 }]}>
                    <View style={S.top}>
                      <Txt size={12} w={600} color={isToday ? C.accent : C.ink}>{fromDay(d).getDate()}</Txt>
                      {list.length > 1 && <View style={S.more}><Txt size={9} w={600} color="#fff" style={{ lineHeight: 13 }}>{list.length}</Txt></View>}
                    </View>
                    <View style={{ flex: 1 }}>{list[0] && <Cover outfit={list[0]} style={{ width: '100%', height: '100%' }} />}</View>
                    <View style={S.weather}>{w && <><Icon name={describe(w.code).icon as IconName} size={13} color={C.soft} /><Txt size={11} color={C.soft} style={{ lineHeight: 14 }}>{Math.round(w.tMax)}°</Txt></>}</View>
                  </View>
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
    </ScrollView>
  );
}

const S = StyleSheet.create({
  cell: { height: 104, borderRadius: 10, overflow: 'hidden', backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  top: { height: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 5 },
  more: { minWidth: 14, height: 14, borderRadius: 7, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  weather: { height: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 2 },
  hint: { marginHorizontal: 14, marginBottom: 14, padding: 14, borderRadius: 14, backgroundColor: C.accentSoft, flexDirection: 'row', alignItems: 'center', gap: 12 },
});

import { router, useNavigation } from 'expo-router';
import { memo, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { FlatList, PixelRatio, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useDays, useSetting, useStore } from '../../data/store.tsx';
import { addDays, daysBetween, fromDay, longDay, monthTitle, today, toDay, weekMonth, weekStart, type Day } from '../../lib/dates.ts';
import type { DayWeather, Outfit } from '../../lib/types.ts';
import { describe } from '../../lib/weather.ts';
import { C, Cover, Icon, IconButton, OUTFIT_RATIO, Title, Txt, type IconName } from '../../ui/kit.tsx';

/** Weeks that can be reached before and after the current one. */
const PAST = 520, FUTURE = 156;
/** The calendar is read in blocks of this many weeks. */
const BLOCK = 8;
const STRIP = 20;

const NONE: Outfit[] = [];

/** Days of the month named above the calendar are white under a gray strip. All other days are gray. */
const Cell = memo(function Cell({ day, isToday, shown, outfits, weather: w }: { day: Day; isToday: boolean; shown: boolean; outfits: Outfit[]; weather?: DayWeather }) {
  const date = fromDay(day);
  const fg = isToday ? '#fff' : C.soft;
  return (
    <Pressable accessibilityRole="button" onPress={() => router.push(`/day/${day}`)}
      accessibilityLabel={[longDay(day), w && `${describe(w.code).label}, ${Math.round(w.tMax)} degrees`, outfits.length ? `${outfits.length} outfit${outfits.length > 1 ? 's' : ''}` : 'no outfit'].filter(Boolean).join(', ')}
      style={{ flex: 1, backgroundColor: shown ? C.card : C.tile }}>
      <View style={[S.strip, isToday && { backgroundColor: C.accent }]}>
        <Txt size={12} w={600} color={isToday ? '#fff' : C.ink} style={S.tight}>{date.getDate()}</Txt>
        {w && <View style={S.weather}><Icon name={describe(w.code).icon as IconName} size={12} color={fg} /><Txt size={11} color={fg} style={S.tight}>{Math.round(w.tMax)}°</Txt></View>}
      </View>
      <View style={{ flex: 1 }}>
        {outfits[0] ? <Cover tall back="transparent" outfit={outfits[0]} style={{ flex: 1 }} /> : <View style={S.empty} />}
        {outfits.length > 1 && <View style={S.more}><Txt size={10} w={600} color="#fff" style={S.tight}>{outfits.length}</Txt></View>}
      </View>
    </Pressable>
  );
});

/** One endless list of weeks. A scroll always stops with a whole week at the top. It opens with the current week in the second row, which is also the row that names the month. */
export default function CalendarTab() {
  const { top: inset } = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const { outfitById } = useStore();
  const [place] = useSetting('place', '');
  const now = today();
  // Fixed while the screen lives, so a new week does not shift the list.
  const [first] = useState(() => addDays(weekStart(now), -7 * PAST));
  const weeks = useMemo(() => Array.from({ length: PAST + 1 + FUTURE }, (_, i) => addDays(first, i * 7)), [first]);
  const indexOf = (day: Day) => Math.min(weeks.length - 1, Math.max(0, Math.floor(daysBetween(first, day) / 7)));
  const current = indexOf(now);
  const [row2, setRow2] = useState(current);
  const row = PixelRatio.roundToNearestPixel(width / 7 / OUTFIT_RATIO + STRIP);

  const block = Math.floor(row2 / BLOCK) * BLOCK;
  const { entries, weather } = useDays(addDays(first, (block - BLOCK) * 7), addDays(first, (block + BLOCK * 3) * 7 - 1));

  const list = useRef<FlatList<Day>>(null);
  /** Brings a week to the second row. */
  const show = (index: number, animated = true) => list.current?.scrollToOffset({ offset: Math.max(0, index - 1) * row, animated });
  const home = useRef(() => {});
  home.current = () => show(current, false);
  const navigation = useNavigation();
  // Opening the tab returns to the current week. Coming back from a day keeps the place.
  useEffect(() => navigation.addListener('tabPress' as never, () => home.current()), [navigation]);

  const title = weekMonth(weeks[row2], now);
  const month = toDay(new Date(title.y, title.m, 1, 12)).slice(0, 7);
  const move = (n: number) => show(indexOf(toDay(new Date(title.y, title.m + n, 1, 12))));

  const outfits = useMemo(() => new Map([...entries].map(([d, l]) => [d, l.map((e) => outfitById.get(e.outfitId)).filter((o) => !!o)])), [entries, outfitById]);
  const render = useCallback(({ item: monday }: { item: Day }) => (
    <View style={{ height: row, flexDirection: 'row' }}>
      {[0, 1, 2, 3, 4, 5, 6].map((n) => {
        const d = addDays(monday, n);
        return <Cell key={d} day={d} isToday={d === now} shown={d.startsWith(month)} weather={weather.get(d)} outfits={outfits.get(d) ?? NONE} />;
      })}
    </View>
  ), [row, now, month, weather, outfits]);

  return (
    <View style={{ flex: 1, paddingTop: inset + 6 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 18, paddingRight: 6, minHeight: 54 }}>
        <Title size={26} style={{ flex: 1 }}>{monthTitle(title.y, title.m)}</Title>
        {row2 !== current && <Pressable accessibilityRole="button" hitSlop={10} onPress={() => show(current)}><Txt w={600} color={C.accent}>Today</Txt></Pressable>}
        <IconButton name="chevron-left" label="Previous month" onPress={() => move(-1)} />
        <IconButton name="chevron-right" label="Next month" onPress={() => move(1)} />
      </View>
      {!place && (
        <Pressable accessibilityRole="button" onPress={() => router.push('/place')} style={S.hint}>
          <Icon name="weather-partly-cloudy" color={C.accent} /><Txt style={{ flex: 1 }}>Choose your city to see the weather here.</Txt><Icon name="chevron-right" color={C.accent} />
        </Pressable>
      )}
      <View style={{ flexDirection: 'row' }}>{['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((d) => <Txt key={d} size={12} color={C.soft} style={{ flex: 1, textAlign: 'center', paddingBottom: 6 }}>{d}</Txt>)}</View>
      <FlatList ref={list} data={weeks} keyExtractor={(d) => d} renderItem={render} style={{ flex: 1 }}
        getItemLayout={(_, index) => ({ length: row, offset: row * index, index })} initialScrollIndex={current - 1} initialNumToRender={6} windowSize={5}
        snapToInterval={row} showsVerticalScrollIndicator={false} scrollEventThrottle={16}
        onScroll={(e) => setRow2(Math.min(weeks.length - 1, Math.max(0, Math.round(e.nativeEvent.contentOffset.y / row)) + 1))} />
    </View>
  );
}

const S = StyleSheet.create({
  strip: { height: STRIP, backgroundColor: C.tile, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 3 },
  weather: { flexDirection: 'row', alignItems: 'center', gap: 1 },
  tight: { lineHeight: 15 },
  empty: { flex: 1, borderRightWidth: StyleSheet.hairlineWidth, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: C.line },
  more: { position: 'absolute', right: 3, bottom: 3, minWidth: 17, height: 17, borderRadius: 9, backgroundColor: C.accent, alignItems: 'center', justifyContent: 'center' },
  hint: { marginHorizontal: 14, marginBottom: 14, padding: 14, borderRadius: 14, backgroundColor: C.accentSoft, flexDirection: 'row', alignItems: 'center', gap: 12 },
});

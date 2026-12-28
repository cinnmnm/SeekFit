import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Pressable, ScrollView, View } from 'react-native';
import { useDays, useSetting, useStore } from '../../data/store.tsx';
import { addDays, longDay, relativeDay, today } from '../../lib/dates.ts';
import type { DayWeather, Entry } from '../../lib/types.ts';
import { describe } from '../../lib/weather.ts';
import { Button, C, Cover, Empty, Header, Icon, IconButton, Input, RATIO, Title, Txt, type IconName } from '../../ui/kit.tsx';
import { LaundryButton } from '../../ui/laundry-sheet.tsx';

export const WeatherCard = ({ w, place }: { w: DayWeather; place?: string }) => (
  <View style={{ backgroundColor: C.card, borderRadius: 18, borderWidth: 1, borderColor: C.line, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 16 }}>
    <Icon name={describe(w.code).icon as IconName} size={42} color={C.accent} />
    <View style={{ flex: 1 }}><Title size={22}>{Math.round(w.tMax)}° <Txt size={16} color={C.soft}>/ {Math.round(w.tMin)}°</Txt></Title><Txt color={C.soft}>{[describe(w.code).label, place].filter(Boolean).join(', ')}</Txt></View>
    <View style={{ gap: 4 }}>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="water-outline" size={16} color={C.soft} /><Txt size={13}>{w.rain.toFixed(1)} mm</Txt></View>
      <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><Icon name="weather-windy" size={16} color={C.soft} /><Txt size={13}>{Math.round(w.wind)} km/h</Txt></View>
    </View>
  </View>
);

function Note({ entry }: { entry: Entry }) {
  const { change } = useStore();
  const [text, setText] = useState(entry.note);
  const latest = useRef({ text, saved: entry.note });
  latest.current.text = text;
  const save = () => { const l = latest.current; if (l.text.trim() !== l.saved) { l.saved = l.text.trim(); void change((r) => r.setNote(entry.id, l.text)); } };
  const onLeave = useRef(save);
  onLeave.current = save;
  useEffect(() => () => onLeave.current(), []);
  return <Input value={text} onChangeText={setText} onBlur={save} placeholder="Add a note" maxLength={300} />;
}

export default function DayPage() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const { outfitById, change, showToast } = useStore();
  const { entries, weather, ready } = useDays(date, date);
  const [place] = useSetting('place', '');
  const list = entries.get(date) ?? [];
  const w = weather.get(date);
  const future = date > today();
  const add = () => router.push({ pathname: '/pick', params: { date } });
  const remove = async (e: Entry) => {
    if ((await change((r) => r.removeEntry(e.id).then(() => true))) === null) return;
    showToast({ text: 'Removed from this day', undo: () => void change(async (r) => { const id = await r.addEntry(date, e.outfitId); if (e.note) await r.setNote(id, e.note); }) });
  };
  return (
    <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
      <Header title={longDay(date)} onBack={router.back} right={<><IconButton name="chevron-left" label="Previous day" onPress={() => router.setParams({ date: addDays(date, -1) })} /><IconButton name="chevron-right" label="Next day" onPress={() => router.setParams({ date: addDays(date, 1) })} /></>} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, gap: 20, paddingBottom: 60 }}>
        <Txt color={C.soft} style={{ marginTop: -16 }}>{relativeDay(date)}{list.length ? (future ? ', planned' : ', worn') : ''}</Txt>
        {w && <WeatherCard w={w} place={place && date >= today() ? JSON.parse(place).name : undefined} />}
        {ready && !list.length && <Empty icon="calendar-blank-outline" title={future ? 'Nothing planned' : 'No outfit yet'} text={future ? 'Choose what you would like to wear.' : 'Add what you wore, and it will count in your statistics.'} action={<Button icon="plus" label={future ? 'Plan an outfit' : 'Add an outfit'} onPress={add} />} />}
        {list.map((e) => {
          const o = outfitById.get(e.outfitId);
          return o && (
            <View key={e.id} style={{ gap: 10 }}>
              <Pressable accessibilityRole="button" accessibilityLabel={o.name || 'Outfit'} onPress={() => router.push(`/outfit/${o.id}`)}><Cover outfit={o} size="full" style={{ width: '100%', aspectRatio: RATIO, borderRadius: 18 }} /></Pressable>
              <View style={{ flexDirection: 'row', alignItems: 'center' }}><Txt w={600} size={17} style={{ flex: 1 }}>{o.name || 'Outfit'}</Txt><IconButton name="calendar-remove-outline" label="Remove from this day" onPress={() => remove(e)} /></View>
              <Note entry={e} />
              {!future && <LaundryButton outfit={o} />}
            </View>
          );
        })}
        {!!list.length && <Button kind="plain" icon="plus" label="Add another outfit" onPress={add} />}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

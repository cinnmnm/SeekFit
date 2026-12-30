import { router } from 'expo-router';
import { useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import { showError, useStore } from '../data/store.tsx';
import { phonePlace, refreshWeather, searchCity, setPlace, type Place } from '../lib/forecast.ts';
import { Button, C, Header, Input, Txt } from '../ui/kit.tsx';

export default function PlacePage() {
  const { change } = useStore();
  const [text, setText] = useState('');
  const [results, setResults] = useState<Awaited<ReturnType<typeof searchCity>> | null>(null);
  const [busy, setBusy] = useState(false);
  const run = async (work: () => Promise<void>) => { setBusy(true); try { await work(); } catch (e) { showError(e); } finally { setBusy(false); } };
  const use = ({ name, lat, lon, phone }: Place) => run(async () => {
    if ((await change(async (r) => { await setPlace(r, { name, lat, lon, phone }); await refreshWeather(r, true); return true; }))) router.back();
  });
  const search = () => { if (text.trim().length > 1) void run(async () => setResults(await searchCity(text))); };
  return (
    <View style={{ flex: 1 }}>
      <Header title="Weather location" onBack={router.back} />
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 18, gap: 14 }}>
        <Button kind="plain" icon="crosshairs-gps" label="Use my phone's location" disabled={busy} onPress={() => run(async () => { await use(await phonePlace()); })} />
        <Txt size={13} color={C.soft}>Only your approximate location, to about 1 km, is sent to the weather service Open-Meteo.</Txt>
        <Input value={text} onChangeText={setText} onSubmitEditing={search} placeholder="Or type a city" returnKeyType="search" autoCorrect={false} />
        <Button label="Search" disabled={busy || text.trim().length < 2} onPress={search} />
        {busy && <ActivityIndicator color={C.accent} />}
        {results?.length === 0 && <Txt color={C.soft}>No city found with this name.</Txt>}
        {results?.map((p, i) => (
          <Pressable key={i} accessibilityRole="button" disabled={busy} onPress={() => use(p)} style={{ paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: C.line }}><Txt w={600}>{p.name}</Txt><Txt size={13} color={C.soft}>{p.detail}</Txt></Pressable>
        ))}
      </ScrollView>
    </View>
  );
}

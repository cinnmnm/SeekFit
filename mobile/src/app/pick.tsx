import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { FlatList, Pressable, Switch, View } from 'react-native';
import { useColumns, useDays, useStore } from '../data/store.tsx';
import { longDay } from '../lib/dates.ts';
import { filterOutfits, isWearable, noOutfitFilter } from '../lib/filters.ts';
import { describe, matchesWeather, temperatureTag } from '../lib/weather.ts';
import { Button, C, Cover, Empty, Header, Icon, IconButton, Input, OUTFIT_RATIO, Txt, type IconName } from '../ui/kit.tsx';

/** Has its own search, so filters set in the Wardrobe never hide outfits here. */
export default function PickOutfit() {
  const { date } = useLocalSearchParams<{ date: string }>();
  const { outfits, clothingById, change } = useStore();
  const { weather, ready } = useDays(date, date);
  const columns = Number(useColumns().outfits);
  const [text, setText] = useState('');
  const [byWeather, setByWeather] = useState(true);
  const w = weather.get(date);
  const found = useMemo(() => filterOutfits(outfits, { ...noOutfitFilter, text }, clothingById), [outfits, text, clothingById]);
  const shown = useMemo(() => (w && byWeather ? found.filter((o) => matchesWeather(o, w)) : found), [found, w, byWeather]);
  const untagged = found.filter((o) => !o.temperatures.length).length;
  const choose = async (id: string) => { if (await change((r) => r.addEntry(date, id))) router.dismissTo({ pathname: '/day/[date]', params: { date } }); };
  const create = () => router.push({ pathname: '/outfit/edit', params: { date } });
  return (
    <View style={{ flex: 1 }}>
      <Header title={longDay(date)} onBack={router.back} right={<IconButton name="plus" label="New outfit" onPress={create} />} />
      <View style={{ paddingHorizontal: 16, paddingBottom: 12, gap: 12 }}>
        <Input value={text} onChangeText={setText} placeholder="Search outfits or clothes" />
        {w && (
          <View style={{ backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 16, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Icon name={describe(w.code).icon as IconName} size={30} color={C.accent} />
            <View style={{ flex: 1 }}>
              <Txt w={600}>Matches the weather</Txt>
              <Txt size={13} color={C.soft}>{Math.round(w.tMax)}°, {describe(w.code).label.toLowerCase()} ({temperatureTag(w.tMax).toLowerCase()})</Txt>
            </View>
            <Switch accessibilityLabel="Show only outfits that match the weather" value={byWeather} onValueChange={setByWeather} trackColor={{ true: C.accent, false: C.line }} thumbColor="#fff" />
          </View>
        )}
        {w && byWeather && untagged > 0 && <Txt size={13} color={C.soft}>{untagged === 1 ? '1 outfit has' : `${untagged} outfits have`} no temperature tag, so {untagged === 1 ? 'it is' : 'they are'} hidden.</Txt>}
      </View>
      <FlatList data={ready ? shown : []} key={columns} numColumns={columns} keyExtractor={(o) => o.id} keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingHorizontal: 11, paddingBottom: 40 }}
        ListEmptyComponent={!ready ? undefined : !outfits.length
          ? <Empty icon="tshirt-crew-outline" title="No outfits yet" text="Create your first outfit and it will be added to this day." action={<Button icon="plus" label="New outfit" onPress={create} />} />
          : found.length && byWeather
            ? <Empty icon="weather-partly-cloudy" title="Nothing matches this weather" text="You can still choose any of your outfits." action={<Button label="Show all outfits" onPress={() => setByWeather(false)} />} />
            : <Empty icon="magnify" title="Nothing found" text="Try another word." />}
        renderItem={({ item: o }) => (
          <Pressable accessibilityRole="button" accessibilityLabel={o.name || 'Outfit'} onPress={() => choose(o.id)} style={{ width: `${100 / columns}%`, padding: 5, gap: 5 }}>
            <Cover tall outfit={o} size="full" style={{ width: '100%', aspectRatio: OUTFIT_RATIO, borderRadius: 14 }} />
            {!!o.name && <Txt size={14} w={500} numberOfLines={1}>{o.name}</Txt>}
            {!isWearable(o, clothingById) && <Txt size={13} color={C.accent}>Some clothes unavailable</Txt>}
          </Pressable>
        )} />
    </View>
  );
}

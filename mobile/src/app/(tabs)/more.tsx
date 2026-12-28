import { router } from 'expo-router';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCloud } from '../../data/cloud.tsx';
import { useReminder } from '../../data/reminder.tsx';
import { useColumns, useSetting } from '../../data/store.tsx';
import { TIMES } from '../../lib/reminder.ts';
import { C, Chips, Field, Icon, Title, Txt, type IconName } from '../../ui/kit.tsx';
import { backupText } from '../account.tsx';

const Line = ({ icon, title, text, onPress }: { icon: IconName; title: string; text: string; onPress?: () => void }) => (
  <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line }}>
    <Icon name={icon} color={C.accent} /><View style={{ flex: 1 }}><Txt w={600}>{title}</Txt><Txt size={13} color={C.soft}>{text}</Txt></View>{onPress && <Icon name="chevron-right" color={C.soft} />}
  </Pressable>
);

export default function More() {
  const { top } = useSafeAreaInsets();
  const [place] = useSetting('place', '');
  const columns = useColumns();
  const { time, choose } = useReminder();
  const { session, status, ended, lastBackup } = useCloud();
  const backup = session ? backupText(status, lastBackup) : { icon: 'cloud-off-outline' as const, title: 'Not backed up', text: ended ? 'This phone was signed out. Tap to see why.' : 'Your wardrobe is only on this phone. Tap to sign in or create an account.' };
  return (
    <ScrollView contentContainerStyle={{ paddingTop: top + 14, paddingHorizontal: 18, paddingBottom: 40, gap: 20 }}>
      <Title size={32}>More</Title>
      <View>
        <Line {...backup} onPress={() => router.push('/account')} />
        <Line icon="map-marker-outline" title="Weather location" text={place ? JSON.parse(place).name : 'Not chosen yet'} onPress={() => router.push('/place')} />
      </View>
      <Field label="Evening reminder" hint="only when a day is empty"><Chips single options={['Off', ...TIMES]} value={[time || 'Off']} onChange={([v]) => v && void choose(v === 'Off' ? '' : v)} /></Field>
      <Field label="Clothes in a row"><Chips single options={['2', '3', '4', '5']} value={[columns.clothes]} onChange={([v]) => v && columns.setClothes(v)} /></Field>
      <Field label="Outfits in a row"><Chips single options={['2', '3', '4', '5']} value={[columns.outfits]} onChange={([v]) => v && columns.setOutfits(v)} /></Field>
      <Txt size={13} color={C.soft}>Weather data by Open-Meteo.com</Txt>
    </ScrollView>
  );
}

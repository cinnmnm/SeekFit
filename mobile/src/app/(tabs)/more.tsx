import { DateTimePickerAndroid } from '@react-native-community/datetimepicker';
import { router } from 'expo-router';
import { Pressable, ScrollView, Switch, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useCloud } from '../../data/cloud.tsx';
import { useReminder } from '../../data/reminder.tsx';
import { useColumns, useSetting } from '../../data/store.tsx';
import { C, Chips, Field, Icon, Title, Txt, type IconName } from '../../ui/kit.tsx';
import { backupText } from '../account.tsx';

const Line = ({ icon, title, text, onPress }: { icon: IconName; title: string; text: string; onPress?: () => void }) => (
  <Pressable accessibilityRole={onPress ? 'button' : undefined} disabled={!onPress} onPress={onPress} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, borderBottomWidth: 1, borderBottomColor: C.line }}>
    <Icon name={icon} color={C.accent} /><View style={{ flex: 1 }}><Txt w={600}>{title}</Txt><Txt size={13} color={C.soft}>{text}</Txt></View>{onPress && <Icon name="chevron-right" color={C.soft} />}
  </Pressable>
);

/** A switch, and below it the time while the reminder is on. */
function ReminderSetting() {
  const { on, time, turn, setTime } = useReminder();
  const pick = () => {
    const value = new Date();
    value.setHours(Number(time.slice(0, 2)), Number(time.slice(3)), 0, 0);
    DateTimePickerAndroid.open({ value, mode: 'time', is24Hour: true, onValueChange: (_, d) => setTime([d.getHours(), d.getMinutes()].map((n) => String(n).padStart(2, '0')).join(':')) });
  };
  return (
    <View style={{ gap: 12 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ flex: 1 }}><Txt w={600}>Evening reminder</Txt><Txt size={13} color={C.soft}>Only when today or tomorrow has no outfit</Txt></View>
        <Switch accessibilityLabel="Evening reminder" value={on} onValueChange={(v) => void turn(v)} trackColor={{ true: C.accent, false: C.line }} thumbColor="#fff" />
      </View>
      {on && (
        <Pressable accessibilityRole="button" accessibilityLabel={`Remind me at ${time}. Change the time`} onPress={pick} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 14, paddingHorizontal: 16, paddingVertical: 13 }}>
          <Icon name="clock-outline" color={C.accent} /><Txt style={{ flex: 1 }}>Remind me at</Txt><Txt w={600} size={18}>{time}</Txt>
        </Pressable>
      )}
    </View>
  );
}

export default function More() {
  const { top } = useSafeAreaInsets();
  const [place] = useSetting('place', '');
  const columns = useColumns();
  const { session, status, ended, lastBackup } = useCloud();
  const backup = session ? backupText(status, lastBackup) : { icon: 'cloud-off-outline' as const, title: 'Not backed up', text: ended ? 'This phone was signed out. Tap to see why.' : 'Your wardrobe is only on this phone. Tap to sign in or create an account.' };
  return (
    <ScrollView contentContainerStyle={{ paddingTop: top + 14, paddingHorizontal: 18, paddingBottom: 40, gap: 20 }}>
      <Title size={32}>More</Title>
      <View>
        <Line {...backup} onPress={() => router.push('/account')} />
        <Line icon="map-marker-outline" title="Weather location" text={place ? JSON.parse(place).name : 'Not chosen yet'} onPress={() => router.push('/place')} />
      </View>
      <ReminderSetting />
      <Field label="Clothes in a row"><Chips single options={['2', '3', '4', '5']} value={[columns.clothes]} onChange={([v]) => v && columns.setClothes(v)} /></Field>
      <Field label="Outfits in a row"><Chips single options={['2', '3', '4', '5']} value={[columns.outfits]} onChange={([v]) => v && columns.setOutfits(v)} /></Field>
      <Txt size={13} color={C.soft}>Weather data by Open-Meteo.com</Txt>
    </ScrollView>
  );
}

import * as Notifications from 'expo-notifications';
import { router } from 'expo-router';
import { useCallback, useEffect, useRef } from 'react';
import { Alert, Linking } from 'react-native';
import { addDays, today } from '../lib/dates.ts';
import { planReminders, REMINDER, type Reminder } from '../lib/reminder.ts';
import { showError, useSetting, useStore } from './store.tsx';

const CHANNEL = 'evening';

const schedule = async (list: Reminder[]) => {
  await Notifications.cancelAllScheduledNotificationsAsync();
  for (const r of list) await Notifications.scheduleNotificationAsync({
    content: { title: r.title, body: r.body, data: { day: r.day } },
    trigger: { type: Notifications.SchedulableTriggerInputTypes.DATE, date: r.at, channelId: CHANNEL },
  });
};

const allowed = async () => {
  if (!(await Notifications.requestPermissionsAsync()).granted) return false;
  // Without its own channel the reminder still comes, through a general one. Expo Go cannot make channels.
  await Notifications.setNotificationChannelAsync(CHANNEL, { name: 'Evening reminder', importance: Notifications.AndroidImportance.DEFAULT }).catch((e) => console.warn('No channel for the reminder', e));
  return true;
};

/** The time of the evening reminder, or an empty text when it is off. The permission is asked for only when it is turned on. */
export function useReminder() {
  const [time, setTime] = useSetting(REMINDER, '');
  const choose = useCallback(async (next: string) => {
    let ok = !next;
    try { ok ||= await allowed(); } catch (e) { return showError(e); }
    if (!ok) {
      Alert.alert('Notifications are not allowed', 'Allow them for SeekFit in the phone settings, then turn the reminder on again.', [{ text: 'Not now', style: 'cancel' }, { text: 'Open settings', onPress: () => void Linking.openSettings() }]);
      return;
    }
    setTime(next);
  }, [setTime]);
  return { time, choose };
}

/** Keeps the scheduled reminders in step with the calendar, and opens the right day when one is tapped. */
export function Reminders() {
  const { repo, version, settings } = useStore();
  const time = settings[REMINDER] ?? '';
  const done = useRef('');
  const queue = useRef(Promise.resolve());
  useEffect(() => {
    let live = true;
    const t = setTimeout(() => {
      queue.current = queue.current.then(async () => {
        const filled = time ? new Set((await repo.entries(today(), addDays(today(), 31))).map((e) => e.date)) : new Set<string>();
        const list = planReminders(time, filled), key = JSON.stringify(list);
        if (!live || key === done.current) return;
        await schedule(list);
        done.current = key;
      }).catch((e) => console.warn('The reminder could not be set', e));
    }, 500);
    return () => { live = false; clearTimeout(t); };
  }, [repo, version, time]);

  const tapped = Notifications.useLastNotificationResponse();
  useEffect(() => {
    const day = tapped?.notification.request.content.data?.day;
    if (typeof day !== 'string') return;
    Notifications.clearLastNotificationResponse();
    router.push({ pathname: '/day/[date]', params: { date: day } });
  }, [tapped]);
  return null;
}

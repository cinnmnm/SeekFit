import { addDays, fromDay, toDay, type Day } from './dates.ts';

export const REMINDER = 'phone.reminder';
export const TIMES = ['18:00', '19:00', '20:00', '21:00', '22:00', '23:00'];

export type Reminder = { at: Date; /** The day to open. */ day: Day; title: string; body: string };

/** The reminders for the coming evenings. It asks only for what is missing, and an evening with nothing missing gets none. */
export const planReminders = (time: string, filled: Set<Day>, now = new Date(), evenings = 30): Reminder[] => {
  if (!TIMES.includes(time)) return [];
  const list: Reminder[] = [];
  for (let i = 0; i < evenings; i++) {
    const day = addDays(toDay(now), i), next = addDays(day, 1);
    const at = fromDay(day);
    at.setHours(Number(time.slice(0, 2)), Number(time.slice(3)), 0, 0);
    if (at <= now) continue;
    if (!filled.has(day)) list.push({ at, day, title: 'What did you wear today?', body: filled.has(next) ? 'Add it to your calendar.' : 'Add it to your calendar, or plan tomorrow.' });
    else if (!filled.has(next)) list.push({ at, day: next, title: 'What will you wear tomorrow?', body: 'Plan an outfit for the next day.' });
  }
  return list;
};

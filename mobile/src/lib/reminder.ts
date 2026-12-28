import { addDays, fromDay, toDay, type Day } from './dates.ts';

export const REMINDER = 'phone.reminder';
/** The chosen time, kept while the reminder is off. */
export const REMINDER_TIME = 'phone.reminderTime', USUAL_TIME = '20:00';
export const isTime = (t: string) => /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

export type Reminder = { at: Date; /** The day to open. */ day: Day; title: string; body: string };

/** The reminders for the coming evenings. It asks only for what is missing, and an evening with nothing missing gets none. */
export const planReminders = (time: string, filled: Set<Day>, now = new Date(), evenings = 30): Reminder[] => {
  if (!isTime(time)) return [];
  const morning = Number(time.slice(0, 2)) < 12;
  const list: Reminder[] = [];
  for (let i = 0; i < evenings; i++) {
    const day = addDays(toDay(now), i), next = addDays(day, 1);
    const at = fromDay(day);
    at.setHours(Number(time.slice(0, 2)), Number(time.slice(3)), 0, 0);
    if (at <= now) continue;
    if (!filled.has(day)) list.push({ at, day, title: morning ? 'What will you wear today?' : 'What did you wear today?', body: filled.has(next) ? 'Add it to your calendar.' : 'Add it to your calendar, or plan tomorrow.' });
    else if (!filled.has(next)) list.push({ at, day: next, title: 'What will you wear tomorrow?', body: 'Plan an outfit for the next day.' });
  }
  return list;
};

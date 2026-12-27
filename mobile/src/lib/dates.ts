/** Dates are plain local calendar days, "YYYY-MM-DD". Never use toISOString here: it converts to UTC. */
export type Day = string;

const pad = (n: number) => String(n).padStart(2, '0');

export const toDay = (d: Date): Day => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const today = (now = new Date()): Day => toDay(now);

/** Noon avoids daylight-saving edge cases. */
export const fromDay = (day: Day): Date => {
  const [y, m, d] = day.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};

export const addDays = (day: Day, n: number): Day => {
  const d = fromDay(day);
  d.setDate(d.getDate() + n);
  return toDay(d);
};

export const daysBetween = (a: Day, b: Day): number =>
  Math.round((fromDay(b).getTime() - fromDay(a).getTime()) / 86_400_000);

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
const WEEKDAYS = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];

export const monthTitle = (year: number, month: number) => `${MONTHS[month]} ${year}`;
export const longDay = (day: Day) => {
  const d = fromDay(day);
  return `${WEEKDAYS[d.getDay()]}, ${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
export const shortDay = (day: Day) => {
  const d = fromDay(day);
  return `${d.getDate()} ${MONTHS[d.getMonth()].slice(0, 3)} ${d.getFullYear()}`;
};

/** A moment from the server, such as "2026-12-27 21:15:06.123Z", in local time. */
export const momentText = (utc: string) => {
  const d = new Date(utc.replace(' ', 'T'));
  return `${relativeDay(toDay(d)).replace(/^[TY]/, (c) => c.toLowerCase())}, ${pad(d.getHours())}:${pad(d.getMinutes())}`;
};

export const relativeDay = (day: Day, now: Day = today()): string => {
  const n = daysBetween(day, now);
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  if (n === -1) return 'Tomorrow';
  if (n > 1 && n < 31) return `${n} days ago`;
  return shortDay(day);
};

/** The Monday of the week. */
export const weekStart = (day: Day): Day => addDays(day, -((fromDay(day).getDay() + 6) % 7));

/** The month to name above a week: the new month from the week that has its 1st day. The current week keeps today's month until that day comes. */
export const weekMonth = (monday: Day, now: Day = today()) => {
  const sunday = addDays(monday, 6);
  const d = fromDay(now >= monday && now <= sunday ? now : sunday);
  return { y: d.getFullYear(), m: d.getMonth() };
};

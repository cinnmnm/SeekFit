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

export const relativeDay = (day: Day, now: Day = today()): string => {
  const n = daysBetween(day, now);
  if (n === 0) return 'Today';
  if (n === 1) return 'Yesterday';
  if (n === -1) return 'Tomorrow';
  if (n > 1 && n < 31) return `${n} days ago`;
  return shortDay(day);
};

/** Weeks of a month, Monday first. Days outside the month are null. */
export const monthGrid = (year: number, month: number): (Day | null)[][] => {
  const first = new Date(year, month, 1, 12);
  const count = new Date(year, month + 1, 0, 12).getDate();
  const cells: (Day | null)[] = Array((first.getDay() + 6) % 7).fill(null);
  for (let d = 1; d <= count; d++) cells.push(toDay(new Date(year, month, d, 12)));
  while (cells.length % 7) cells.push(null);
  return Array.from({ length: cells.length / 7 }, (_, i) => cells.slice(i * 7, i * 7 + 7));
};

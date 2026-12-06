/**
 * Working days in Romania: no weekends and no public holidays (Codul muncii, art. 139), including the Orthodox Easter
 * and Pentecost days. Dates are 'YYYY-MM-DD' strings and are handled in UTC, so time zones do not shift them.
 */

const DAY = 86_400_000;

const iso = (t: number) => new Date(t).toISOString().slice(0, 10);
const time = (d: string) => Date.parse(`${d}T00:00:00Z`);

/** Orthodox Easter Sunday of `year` (Meeus' Julian algorithm, moved to the Gregorian calendar; valid 1900–2099). */
export function orthodoxEaster(year: number): string {
  const a = year % 4;
  const b = year % 7;
  const c = year % 19;
  const d = (19 * c + 15) % 30;
  const e = (2 * a + 4 * b - d + 34) % 7;
  const month = Math.floor((d + e + 114) / 31);
  const day = ((d + e + 114) % 31) + 1;
  return iso(Date.UTC(year, month - 1, day) + 13 * DAY);
}

const holidayCache = new Map<number, Set<string>>();

/** Romanian public holidays of `year`. */
export function romanianHolidays(year: number): Set<string> {
  let days = holidayCache.get(year);
  if (days) return days;
  const fixed = ['01-01', '01-02', '01-06', '01-07', '01-24', '05-01', '06-01', '08-15', '11-30', '12-01', '12-25', '12-26'];
  const easter = time(orthodoxEaster(year));
  // Good Friday, Easter Sunday and Monday, Pentecost Sunday and Monday.
  const moving = [-2, 0, 1, 49, 50].map(offset => iso(easter + offset * DAY));
  days = new Set([...fixed.map(md => `${year}-${md}`), ...moving]);
  holidayCache.set(year, days);
  return days;
}

export function isWorkingDay(date: string): boolean {
  const weekday = new Date(time(date)).getUTCDay();
  return weekday !== 0 && weekday !== 6 && !romanianHolidays(Number(date.slice(0, 4))).has(date);
}

/** `date` itself if it is a working day, otherwise the next working day. */
export function nextWorkingDay(date: string): string {
  let t = time(date);
  while (!isWorkingDay(iso(t))) t += DAY;
  return iso(t);
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return Math.round((time(to) - time(from)) / DAY);
}

/** Today in the browser's own time zone, as 'YYYY-MM-DD'. */
export function localToday(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

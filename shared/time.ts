/** Clinic-local time. Every "today" in the product is the clinic's day, not UTC. */

export const CLINIC_TZ = "Asia/Riyadh";

const partsFormat = new Map<string, Intl.DateTimeFormat>();

function parts(date: Date, tz: string) {
  let format = partsFormat.get(tz);
  if (!format) {
    format = new Intl.DateTimeFormat("en-CA", {
      timeZone: tz,
      hourCycle: "h23",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit"
    });
    partsFormat.set(tz, format);
  }
  const out: Record<string, string> = {};
  for (const p of format.formatToParts(date)) out[p.type] = p.value;
  return out as Record<"year" | "month" | "day" | "hour" | "minute" | "second", string>;
}

/** YYYY-MM-DD in the clinic's zone. */
export function dayOf(date: Date | string, tz = CLINIC_TZ): string {
  const p = parts(new Date(date), tz);
  return `${p.year}-${p.month}-${p.day}`;
}

/** Minutes since the clinic's midnight. */
export function minuteOf(date: Date | string, tz = CLINIC_TZ): number {
  const p = parts(new Date(date), tz);
  return Number(p.hour) * 60 + Number(p.minute);
}

/** The instant for a clinic day and minute. */
export function at(day: string, minute: number, tz = CLINIC_TZ): Date {
  const [y = 0, m = 1, d = 1] = day.split("-").map(Number);
  const guess = Date.UTC(y, m - 1, d, 0, minute);
  const p = parts(new Date(guess), tz);
  const shown = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute, +p.second);
  return new Date(guess - (shown - guess));
}

export function addDays(day: string, count: number): string {
  const [y = 0, m = 1, d = 1] = day.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d + count)).toISOString().slice(0, 10);
}

/** 0 = Sunday … 6 = Saturday. */
export function weekday(day: string): number {
  return new Date(`${day}T00:00:00Z`).getUTCDay();
}

export function isDay(value: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return !Number.isNaN(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

/** «17:30» → 1050. */
export function toMinute(hhmm: string): number {
  const [h = 0, m = 0] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

export function toHHMM(minute: number): string {
  return `${String(Math.floor(minute / 60)).padStart(2, "0")}:${String(minute % 60).padStart(2, "0")}`;
}

export type Shift = [start: string, end: string];
export type WorkingHours = { days: number[]; shifts: Shift[]; slotMinutes: number };

/** Every bookable start minute on that day. Empty on a day off. */
export function slotMinutes(day: string, hours: WorkingHours): number[] {
  if (!hours.days.includes(weekday(day))) return [];
  const out: number[] = [];
  for (const [start, end] of hours.shifts) {
    for (let m = toMinute(start); m + hours.slotMinutes <= toMinute(end); m += hours.slotMinutes) out.push(m);
  }
  return out;
}

export function ageOn(birthDate: string, today: string): number {
  const years = Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4));
  return today.slice(5) < birthDate.slice(5) ? years - 1 : years;
}

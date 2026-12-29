import { useSyncExternalStore } from "react";
import type { PayMethod, Role, Status, VisitType } from "../../shared/flow.js";
import { ALLERGY_CLASSES, type AllergyClass } from "../../shared/drugs.js";
import { formatRiyals } from "../../shared/money.js";
import { ageOn, CLINIC_TZ, dayOf } from "../../shared/time.js";
import { type Lang, useLang } from "./lang.js";

type Pair = [ar: string, en: string];

export const STATUS: Record<Status, Pair> = {
  booked: ["لم يصل بعد", "Not here yet"],
  arrived: ["في الانتظار", "Waiting"],
  in_visit: ["عند الطبيب", "With the doctor"],
  checkout: ["عند المحاسبة", "At the desk"],
  done: ["انتهى", "Finished"],
  no_show: ["لم يحضر", "Did not come"],
  cancelled: ["ملغي", "Cancelled"]
};
export const TYPE: Record<VisitType, Pair> = {
  new: ["كشف", "Consultation"],
  follow_up: ["مراجعة", "Follow-up"],
  procedure: ["إجراء", "Procedure"]
};
export const METHOD: Record<PayMethod, Pair> = {
  mada: ["مدى", "mada"],
  cash: ["نقدًا", "Cash"],
  card: ["بطاقة ائتمان", "Credit card"],
  transfer: ["تحويل بنكي", "Bank transfer"]
};
export const ROLE: Record<Role, Pair> = { doctor: ["الطبيب", "Doctor"], reception: ["الاستقبال", "Reception"] };

/** Arabic counts change the noun: يوم، يومان، 3 أيام، 11 يومًا. */
export function arCount(n: number, one: string, two: string, few: string, many: string): string {
  const tail = n % 100;
  if (n === 1) return one;
  if (n === 2) return two;
  if (tail >= 3 && tail <= 10) return `${n} ${few}`;
  return `${n} ${many}`;
}

const cache = new Map<string, Intl.DateTimeFormat>();
function show(lang: Lang, options: Intl.DateTimeFormatOptions, value: string | Date, hijri = false): string {
  const locale = lang === "ar" ? (hijri ? "ar-SA-u-nu-latn-ca-islamic-umalqura" : "ar-SA-u-nu-latn-ca-gregory") : hijri ? "en-GB-u-ca-islamic-umalqura" : "en-GB";
  const key = locale + JSON.stringify(options);
  let format = cache.get(key);
  if (!format) {
    format = new Intl.DateTimeFormat(locale, { timeZone: CLINIC_TZ, ...options });
    cache.set(key, format);
  }
  return format.format(new Date(value));
}

export function useFormat() {
  const { lang, tx } = useLang();
  const pair = (p: Pair) => p[lang === "ar" ? 0 : 1];
  const noon = (day: string) => `${day}T09:00:00Z`;
  return {
    pair,
    /** Between items of a list. */
    sep: tx("، ", ", "),
    /** Known groups have a name in both languages; anything else stays as it was typed. */
    allergy: (a: { substance: string; cls: string | null }) => (lang === "en" && a.cls && a.cls in ALLERGY_CLASSES ? ALLERGY_CLASSES[a.cls as AllergyClass].en : a.substance),
    time: (v: string | Date) => show(lang, { hour: "numeric", minute: "2-digit", hour12: true }, v),
    date: (v: string | Date) => show(lang, { day: "numeric", month: "short", year: "numeric" }, v),
    dayLong: (day: string) => show(lang, { weekday: "long", day: "numeric", month: "long" }, noon(day)),
    dayShort: (day: string) => show(lang, { weekday: "short" }, noon(day)),
    dayMonth: (day: string) => show(lang, { day: "numeric", month: "short" }, noon(day)),
    monthYear: (day: string) => show(lang, { month: "long", year: "numeric" }, noon(day)),
    weekdayLetter: (i: number) => show(lang, { weekday: lang === "ar" ? "narrow" : "short" }, `2026-11-0${i + 1}T09:00:00Z`),
    monthName: (day: string) => show(lang, { month: "short" }, noon(day)),
    hijri: (day: string) => show(lang, { day: "numeric", month: "long", year: "numeric" }, noon(day), true),
    weekdayName: (i: number) => show(lang, { weekday: "long" }, `2026-11-0${i + 1}T09:00:00Z`),
    money: (halalas: number) => tx(`${formatRiyals(halalas)} ريال`, `SAR ${formatRiyals(halalas)}`),
    minutes: (n: number) =>
      n < 1
        ? tx("أقل من دقيقة", "under a minute")
        : n < 60
        ? tx(`${n} د`, `${n} min`)
        : tx(`${Math.floor(n / 60)} س ${n % 60 ? `${n % 60} د` : ""}`.trim(), `${Math.floor(n / 60)} h ${n % 60 ? `${n % 60} min` : ""}`.trim()),
    age: (birthDate: string) => {
      const today = dayOf(new Date());
      const years = ageOn(birthDate, today);
      if (years >= 2) return tx(arCount(years, "سنة", "سنتان", "سنوات", "سنة"), `${years} yrs`);
      const months = Math.max(0, (Number(today.slice(0, 4)) - Number(birthDate.slice(0, 4))) * 12 + Number(today.slice(5, 7)) - Number(birthDate.slice(5, 7)) - (today.slice(8) < birthDate.slice(8) ? 1 : 0));
      return tx(arCount(months, "شهر", "شهران", "أشهر", "شهرًا"), `${months} mo`);
    },
    gender: (g: "m" | "f") => (g === "m" ? tx("ذكر", "Male") : tx("أنثى", "Female"))
  };
}

let ticking = Date.now();
const listeners = new Set<() => void>();
let timer: ReturnType<typeof setInterval> | null = null;
/** The current time, refreshed every 20 seconds for waiting times. */
export function useNow(): number {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      timer ??= setInterval(() => {
        ticking = Date.now();
        for (const l of listeners) l();
      }, 20_000);
      return () => {
        listeners.delete(listener);
        if (listeners.size === 0 && timer) {
          clearInterval(timer);
          timer = null;
        }
      };
    },
    () => ticking
  );
}

export const minutesSince = (from: string | null, now: number) => (from ? Math.max(0, Math.floor((now - new Date(from).getTime()) / 60_000)) : 0);

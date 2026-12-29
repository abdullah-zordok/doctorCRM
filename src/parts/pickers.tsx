import { ChevronLeft, ChevronRight, Search, UserPlus } from "lucide-react";
import { useDeferredValue, useId, useState } from "react";
import { addDays, dayOf, weekday } from "../../shared/time.js";
import { displayPhone } from "../../shared/text.js";
import type { PatientBrief } from "../../shared/types.js";
import { usePatients, useSlots } from "../lib/api.js";
import { useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { Button, buttonClass, chip, cx, Loading, Ltr, PersonLine } from "../ui/kit.js";

export function PatientPicker({ onPick, onNew }: { onPick: (p: PatientBrief) => void; onNew: (typed: string) => void }) {
  const { tx } = useLang();
  const [q, setQ] = useState("");
  const search = useDeferredValue(q.trim());
  const found = usePatients(search, 1);
  const id = useId();
  const items = found.data?.items.slice(0, 6) ?? [];
  return (
    <div className="flex flex-col gap-3">
      <label htmlFor={id} className="text-sm font-medium text-ink-2">
        {tx("من المريض؟", "Who is the patient?")}
      </label>
      <div className="relative">
        <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4.5 -translate-y-1/2 text-ink-3" aria-hidden />
        <input id={id} autoFocus className="field !ps-10.5" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx("الاسم أو الجوال أو رقم الملف", "Name, mobile or file number")} autoComplete="off" />
      </div>
      <ul className="-mx-2 flex min-h-72 flex-col">
        {items.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onPick(p)} className="flex w-full items-center justify-between gap-3 rounded-field px-2 py-2 text-start hover:bg-ground">
              <PersonLine patient={p} />
              <Ltr className="text-sm text-ink-2">{displayPhone(p.phone)}</Ltr>
            </button>
          </li>
        ))}
        {found.isSuccess && items.length === 0 && <li className="px-2 py-3 text-ink-2">{tx("لا يوجد مريض بهذا الاسم أو الرقم.", "No patient with this name or number.")}</li>}
      </ul>
      <Button look="soft" onClick={() => onNew(q.trim())}>
        <UserPlus className="size-4.5" aria-hidden />
        {tx("تسجيل مريض جديد", "Register a new patient")}
      </Button>
    </div>
  );
}

export function DayPicker({ day, onChange, min }: { day: string; onChange: (day: string) => void; min?: string }) {
  const { tx } = useLang();
  const f = useFormat();
  const [from, setFrom] = useState(() => (min && addDays(day, -2) < min ? min : addDays(day, -2)));
  const today = dayOf(new Date());
  const back = addDays(from, -7);
  const start = day < from || day > addDays(from, 6) ? day : from;
  return (
    <div className="flex items-stretch gap-1">
      <Button size="icon" look="quiet" aria-label={tx("الأسبوع السابق", "Previous week")} className="h-auto max-sm:w-8" disabled={min !== undefined && addDays(start, -1) < min} onClick={() => setFrom(min && back < min ? min : back)}>
        <ChevronLeft className="flip-rtl size-5" aria-hidden />
      </Button>
      <div className="grid flex-1 grid-cols-7 gap-1.5 max-sm:grid-cols-4">
        {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((d, i) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === day}
            onClick={() => {
              setFrom(start);
              onChange(d);
            }}
            className={cx("flex flex-col items-center rounded-field border py-2 leading-tight transition-colors", i > 3 && "max-sm:hidden", d === day ? "border-brand bg-brand text-white" : "border-line hover:border-line-2 hover:bg-ground")}
          >
            <span className={cx("text-xs", d === day ? "text-white" : "text-ink-3")}>{d === today ? tx("اليوم", "Today") : f.dayShort(d)}</span>
            <span className="text-lg leading-tight font-semibold">{Number(d.slice(8))}</span>
            <span className={cx("text-xs", d === day ? "text-white" : "text-ink-3")}>{f.monthName(d)}</span>
          </button>
        ))}
      </div>
      <Button size="icon" look="quiet" aria-label={tx("الأسبوع التالي", "Next week")} className="h-auto max-sm:w-8" onClick={() => setFrom(addDays(start, 7))}>
        <ChevronRight className="flip-rtl size-5" aria-hidden />
      </Button>
    </div>
  );
}

export function SlotPicker({ value, day: firstDay, onChange }: { value: string | null; day?: string; onChange: (startsAt: string) => void }) {
  const { tx } = useLang();
  const f = useFormat();
  const today = dayOf(new Date());
  const [day, setDay] = useState(value ? dayOf(value) : (firstDay ?? today));
  const slots = useSlots(day);
  const open = slots.data?.filter((s) => !s.past && !s.taken) ?? [];
  return (
    <div className="flex flex-col gap-3">
      <DayPicker day={day} onChange={setDay} min={today} />
      {slots.isPending ? (
        <Loading rows={2} />
      ) : open.length === 0 ? (
        <p className="rounded-field bg-ground px-4 py-3 text-ink-2">
          {slots.data?.length ? tx("لا يوجد وقت فاضي في هذا اليوم.", "No free time on this day.") : tx("العيادة مغلقة في هذا اليوم.", "The clinic is closed on this day.")}
        </p>
      ) : (
        <div role="group" aria-label={tx("الأوقات المتاحة", "Free times")} className="grid grid-cols-[repeat(auto-fill,minmax(5.5rem,1fr))] gap-2">
          {open.map((s) => (
            <button
              key={s.startsAt}
              type="button"
              aria-pressed={value === s.startsAt}
              onClick={() => onChange(s.startsAt)}
              className={chip(value === s.startsAt, "min-h-10.5 tabular-nums")}
            >
              {f.time(s.startsAt)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** A whole month. A dot under a day means it has bookings. */
export function MonthCalendar({ day, onChange, counts, month, onMonth, workDays }: { day: string; onChange: (day: string) => void; counts: Map<string, number>; month: string; onMonth: (first: string) => void; workDays: number[] }) {
  const { tx } = useLang();
  const f = useFormat();
  const today = dayOf(new Date());
  const start = addDays(month, -weekday(month));
  const inMonth = (d: string) => d.slice(0, 7) === month.slice(0, 7);
  const cells = Array.from({ length: 42 }, (_, i) => addDays(start, i));
  const rows = cells.slice(35).some(inMonth) ? 42 : 35;
  const turn = (by: number) => onMonth(`${addDays(month, by < 0 ? -1 : 31).slice(0, 7)}-01`);
  return (
    <div>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="text-title font-semibold">{f.monthYear(month)}</h2>
        <span className="-me-2 flex">
          <button type="button" className={buttonClass({ look: "quiet", size: "icon-sm" })} aria-label={tx("الشهر السابق", "Previous month")} onClick={() => turn(-1)}>
            <ChevronLeft className="flip-rtl size-5" aria-hidden />
          </button>
          <button type="button" className={buttonClass({ look: "quiet", size: "icon-sm" })} aria-label={tx("الشهر التالي", "Next month")} onClick={() => turn(1)}>
            <ChevronRight className="flip-rtl size-5" aria-hidden />
          </button>
        </span>
      </div>
      <div className="grid grid-cols-7 gap-y-1 text-center">
        {[0, 1, 2, 3, 4, 5, 6].map((d) => (
          <span key={d} title={f.weekdayName(d)} className="pb-1 text-xs text-ink-3">
            {f.weekdayLetter(d)}
          </span>
        ))}
        {cells.slice(0, rows).map((d) => {
          const n = counts.get(d) ?? 0;
          const on = d === day;
          return (
            <button
              key={d}
              type="button"
              aria-pressed={on}
              aria-label={`${f.dayLong(d)}${n ? `${f.sep}${tx(`${n} موعد`, `${n} bookings`)}` : ""}`}
              onClick={() => onChange(d)}
              className={cx(
                "relative mx-auto grid size-10 place-items-center rounded-field text-sm tabular-nums transition-colors",
                on ? "bg-brand font-semibold text-white" : cx("hover:bg-mute", !inMonth(d) || !workDays.includes(weekday(d)) ? "text-ink-3" : "font-medium", d === today && "bg-brand-soft text-brand-ink"),
                !inMonth(d) && !on && "opacity-60"
              )}
            >
              {Number(d.slice(8))}
              {n > 0 && inMonth(d) && <span aria-hidden className={cx("absolute bottom-1.5 size-1 rounded-full", on ? "bg-white" : "bg-brand")} />}
            </button>
          );
        })}
      </div>
    </div>
  );
}

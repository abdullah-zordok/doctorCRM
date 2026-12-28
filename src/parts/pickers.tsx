import { ChevronLeft, ChevronRight, Search, UserPlus } from "lucide-react";
import { useDeferredValue, useId, useState } from "react";
import { addDays, dayOf } from "../../shared/time.js";
import { displayPhone } from "../../shared/text.js";
import type { PatientBrief } from "../../shared/types.js";
import { usePatients, useSlots } from "../lib/api.js";
import { useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { Button, cx, FileBlock, Loading, Ltr } from "../ui/kit.js";

export function PatientPicker({ onPick, onNew }: { onPick: (p: PatientBrief) => void; onNew: (typed: string) => void }) {
  const { tx, name } = useLang();
  const f = useFormat();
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
        <Search className="pointer-events-none absolute start-3 top-1/2 size-4.5 -translate-y-1/2 text-ink-3" aria-hidden />
        <input id={id} autoFocus className="field ps-10" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx("الاسم أو الجوال أو رقم الملف", "Name, mobile or file number")} autoComplete="off" />
      </div>
      <ul className="-mx-2 flex min-h-56 flex-col">
        {items.map((p) => (
          <li key={p.id}>
            <button type="button" onClick={() => onPick(p)} className="flex w-full items-center justify-between gap-3 rounded-field px-2 py-2 text-start hover:bg-ground">
              <span className="min-w-0">
                <span className="flex items-center gap-2 font-medium">
                  <span className="truncate">{name(p)}</span>
                  <FileBlock no={p.fileNo} />
                </span>
                <span className="text-sm text-ink-3">{f.age(p.birthDate)}</span>
              </span>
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
    <div className="flex items-stretch gap-1.5">
      <Button size="icon" look="quiet" aria-label={tx("الأسبوع السابق", "Previous week")} className="h-auto" disabled={min !== undefined && addDays(start, -1) < min} onClick={() => setFrom(min && back < min ? min : back)}>
        <ChevronLeft className="flip-rtl size-5" aria-hidden />
      </Button>
      <div className="grid flex-1 grid-cols-7 gap-1 max-sm:grid-cols-5">
        {Array.from({ length: 7 }, (_, i) => addDays(start, i)).map((d, i) => (
          <button
            key={d}
            type="button"
            aria-pressed={d === day}
            onClick={() => {
              setFrom(start);
              onChange(d);
            }}
            className={cx("flex flex-col items-center rounded-field border py-1.5 leading-tight transition-colors", i > 4 && "max-sm:hidden", d === day ? "border-green bg-green text-white" : "border-transparent hover:border-line-2 hover:bg-carton")}
          >
            <span className={cx("text-xs", d === day ? "text-white/90" : "text-ink-3")}>{d === today ? tx("اليوم", "Today") : f.dayShort(d)}</span>
            <span className="text-lg leading-tight font-semibold">{Number(d.slice(8))}</span>
            <span className={cx("text-xs", d === day ? "text-white/90" : "text-ink-3")}>{f.monthName(d)}</span>
          </button>
        ))}
      </div>
      <Button size="icon" look="quiet" aria-label={tx("الأسبوع التالي", "Next week")} className="h-auto" onClick={() => setFrom(addDays(start, 7))}>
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
        <div role="group" aria-label={tx("الأوقات المتاحة", "Free times")} className="grid grid-cols-[repeat(auto-fill,minmax(5.25rem,1fr))] gap-1.5">
          {open.map((s) => (
            <button
              key={s.startsAt}
              type="button"
              aria-pressed={value === s.startsAt}
              onClick={() => onChange(s.startsAt)}
              className={cx("min-h-10 rounded-full border text-sm font-medium transition-colors", value === s.startsAt ? "border-green bg-green text-white" : "border-line-2 bg-carton hover:border-green hover:text-green")}
            >
              {f.time(s.startsAt)}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

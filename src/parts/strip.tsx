import { Armchair, Check, Slash, Stethoscope, Wallet } from "lucide-react";
import { type ButtonHTMLAttributes, useEffect, useMemo, useRef } from "react";
import { minuteOf, slotMinutes, at } from "../../shared/time.js";
import type { Appointment, Clinic } from "../../shared/types.js";
import { STATUS, useFormat, useNow } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { cx } from "../ui/kit.js";

const TABLET = { booked: "#ffffff", arrived: "var(--color-wait)", in_visit: "var(--color-now)", checkout: "var(--color-desk)" } as const;
const ICON = { arrived: Armchair, in_visit: Stethoscope, checkout: Wallet, done: Check, no_show: Slash } as const;

/**
 * The whole day as one strip of tablets. A finished patient is a pressed-out
 * pocket, a free time is an empty one that can be booked.
 */
export function DayStrip({
  day,
  clinic,
  appointments,
  onOpen,
  onBook
}: {
  day: string;
  clinic: Clinic;
  appointments: Appointment[];
  onOpen: (a: Appointment) => void;
  onBook: (startsAt: string) => void;
}) {
  const { tx, name } = useLang();
  const f = useFormat();
  const now = useNow();
  const box = useRef<HTMLOListElement>(null);

  const cells = useMemo(() => {
    const live = appointments.filter((a) => a.status !== "cancelled");
    const minutes = new Set(slotMinutes(day, { days: clinic.workDays, shifts: clinic.shifts, slotMinutes: clinic.slotMinutes }));
    for (const a of live) if (!a.walkIn) minutes.add(minuteOf(a.startsAt));
    const rows = [...minutes].map((m) => {
      const at_ = at(day, m).toISOString();
      const here = live.filter((a) => !a.walkIn && a.startsAt === at_);
      // A time can hold someone who did not come and the person booked after them.
      return { key: at_, startsAt: at_, a: here.find((a) => a.status !== "no_show") ?? here[0] };
    });
    for (const a of live) if (a.walkIn) rows.push({ key: a.id, startsAt: a.startsAt, a });
    return rows.sort((x, y) => x.startsAt.localeCompare(y.startsAt));
  }, [appointments, clinic, day]);

  const nowIndex = cells.findIndex((c) => new Date(c.startsAt).getTime() > now);
  useEffect(() => {
    const list = box.current;
    const cell = list?.children[Math.max(0, nowIndex - 1)] as HTMLElement | undefined;
    if (list && cell) {
      const target = cell.offsetLeft - list.clientWidth / 2 + cell.offsetWidth / 2;
      list.scrollTo({ left: target });
    }
    // Only when the day changes: later on, the person may have scrolled on purpose.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [day, cells.length > 0]);

  if (cells.length === 0) return <p className="rounded-carton bg-foil px-5 py-4 text-ink-2">{tx("العيادة مغلقة في هذا اليوم.", "The clinic is closed on this day.")}</p>;

  return (
    <ol ref={box} aria-label={tx("مواعيد اليوم بالترتيب", "The day in order")} className="relative flex snap-x gap-0.5 overflow-x-auto overscroll-x-contain rounded-carton bg-foil px-2 pt-3 pb-2" style={{ scrollbarWidth: "thin" }}>
      {cells.map((c, i) => {
        const past = new Date(c.startsAt).getTime() <= now;
        const time = f.time(c.startsAt);
        const Icon = c.a && c.a.status in ICON ? ICON[c.a.status as keyof typeof ICON] : null;
        const kind = !c.a ? (past ? "gone" : "free") : c.a.status === "done" ? "popped" : c.a.status === "no_show" ? "gone" : "tablet";
        const label = c.a ? `${time}${f.sep}${name(c.a.patient)}${f.sep}${f.pair(STATUS[c.a.status])}` : past ? `${time}${f.sep}${tx("فات", "passed")}` : tx(`احجز ${time}`, `Book ${time}`);
        return (
          <li key={c.key} className={cx("relative flex min-w-13 flex-1 snap-center flex-col items-center gap-1", i === nowIndex && "before:absolute before:-top-1.5 before:bottom-0 before:-start-[2px] before:w-[3px] before:rounded-full before:bg-green")}>
            <Pocket
              mark={c.a ? c.a.status : ""}
              disabled={!c.a && past}
              title={label}
              aria-label={label}
              onClick={() => (c.a ? onOpen(c.a) : onBook(c.startsAt))}
              className={cx("pocket transition-transform duration-150", (c.a || !past) && "hover:scale-108", kind === "free" && "group hover:border-green hover:bg-carton")}
              data-kind={kind}
              style={c.a && c.a.status in TABLET ? ({ "--tablet": TABLET[c.a.status as keyof typeof TABLET] } as React.CSSProperties) : undefined}
            >
              {Icon ? <Icon className="size-4.5" strokeWidth={2} aria-hidden /> : null}
              {kind === "free" && <span className="text-lg leading-none text-green opacity-0 transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100" aria-hidden>+</span>}
            </Pocket>
            <span className={cx("text-[0.6875rem] leading-none whitespace-nowrap", past ? "text-ink-2" : "font-semibold text-ink")}>{time}</span>
          </li>
        );
      })}
    </ol>
  );
}

const POP = [{ transform: "scale(1)" }, { transform: "scale(0.8)", offset: 0.35 }, { transform: "scale(1.1)", offset: 0.7 }, { transform: "scale(1)" }];

/** Presses like a tablet when the patient in it moves to another place. */
function Pocket({ mark, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & { mark: string }) {
  const el = useRef<HTMLButtonElement>(null);
  const before = useRef(mark);
  useEffect(() => {
    if (before.current !== mark && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
      el.current?.animate(POP, { duration: 420, easing: "cubic-bezier(0.22, 1, 0.36, 1)" });
    }
    before.current = mark;
  }, [mark]);
  return <button ref={el} type="button" {...rest} />;
}

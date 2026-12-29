import { CalendarPlus, CalendarX2, ChevronLeft, ChevronRight, Search } from "lucide-react";
import { useMemo, useState } from "react";
import { addDays, dayOf } from "../../shared/time.js";
import { foldName, latinDigits } from "../../shared/text.js";
import type { Appointment } from "../../shared/types.js";
import { useAppointments, useSlots } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { AppointmentDialog, useMove } from "../parts/appointment.js";
import { BookingDialog, type BookingStart } from "../parts/booking.js";
import { InvoiceDialog } from "../parts/invoice.js";
import { MonthCalendar } from "../parts/pickers.js";
import { VisitTable } from "../parts/visit-table.js";
import { Button, buttonClass, Card, chip, cx, Empty, Loading, PageHead, split, splitSide, Tabs } from "../ui/kit.js";

type View = "all" | "open" | "done" | "off";
const VIEW: Record<View, (a: Appointment) => boolean> = {
  all: () => true,
  open: (a) => ["booked", "arrived", "in_visit", "checkout"].includes(a.status),
  done: (a) => a.status === "done",
  off: (a) => a.status === "no_show" || a.status === "cancelled"
};
const monthOf = (day: string) => `${day.slice(0, 7)}-01`;
const lastOf = (month: string) => addDays(monthOf(addDays(month, 31)), -1);

export function AppointmentsPage() {
  const { tx } = useLang();
  const f = useFormat();
  const { clinic } = useSession();
  const today = dayOf(new Date());
  const [day, setDay] = useState(today);
  const [month, setMonth] = useState(monthOf(today));
  const [view, setView] = useState<View>("all");
  const [q, setQ] = useState("");
  const list = useAppointments(day, day);
  const wholeMonth = useAppointments(month, lastOf(month));
  const slots = useSlots(day);
  const { move, busyId } = useMove();
  const [open, setOpen] = useState<{ view: string } | { pay: string } | { book: BookingStart } | null>(null);
  const items = list.isPlaceholderData ? undefined : list.data;
  const viewed = open && "view" in open ? items?.find((a) => a.id === open.view) : undefined;

  const counts = useMemo(() => {
    const map = new Map<string, number>();
    for (const a of wholeMonth.data ?? []) if (a.status !== "cancelled") map.set(dayOf(a.startsAt), (map.get(dayOf(a.startsAt)) ?? 0) + 1);
    return map;
  }, [wholeMonth.data]);
  const go = (to: string) => {
    setDay(to);
    setMonth(monthOf(to));
  };

  const words = foldName(latinDigits(q)).split(" ").filter(Boolean);
  const shown = items?.filter(VIEW[view]).filter((a) => {
    const text = `${foldName(`${a.patient.nameAr} ${a.patient.nameEn}`)} ${a.patient.fileNo} 0${a.patient.phone.replace("+966", "")}`;
    return words.every((w) => text.includes(w));
  });
  const free = slots.data?.filter((s) => !s.past && !s.taken) ?? [];
  const tabs: [View, string][] = [["all", tx("الكل", "All")], ["open", tx("لم تنتهِ", "Open")], ["done", tx("انتهت", "Finished")], ["off", tx("ملغية ولم يحضروا", "Cancelled or missed")]];

  return (
    <div className="flex flex-col gap-5">
      <PageHead title={tx("المواعيد", "Bookings")} sub={`${f.dayLong(day)}${f.sep}${f.hijri(day)}`}>
        <Button look="main" disabled={day < today} onClick={() => setOpen({ book: { day } })}>
          <CalendarPlus className="size-4.5" aria-hidden />
          {tx("موعد جديد", "New booking")}
        </Button>
      </PageHead>

      <div className={split}>
        <Card flush className="self-start">
          <div className="flex flex-wrap items-center justify-between gap-3 px-4 pt-4 sm:px-6 sm:pt-5">
            <div className="flex items-center gap-1.5">
              <button type="button" className={buttonClass({ size: "icon" })} aria-label={tx("اليوم السابق", "Previous day")} onClick={() => go(addDays(day, -1))}>
                <ChevronLeft className="flip-rtl size-5" aria-hidden />
              </button>
              <Button disabled={day === today} onClick={() => go(today)}>
                {tx("اليوم", "Today")}
              </Button>
              <button type="button" className={buttonClass({ size: "icon" })} aria-label={tx("اليوم التالي", "Next day")} onClick={() => go(addDays(day, 1))}>
                <ChevronRight className="flip-rtl size-5" aria-hidden />
              </button>
            </div>
            <label className="relative w-full sm:w-80">
              <span className="sr-only">{tx("ابحث في مواعيد هذا اليوم", "Search this day")}</span>
              <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4.5 -translate-y-1/2 text-ink-3" aria-hidden />
              <input type="search" className="field !ps-10.5" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx("ابحث في مواعيد هذا اليوم", "Search this day")} />
            </label>
          </div>
          <Tabs label={tx("أي مواعيد", "Which bookings")} value={view} onChange={setView} className="mt-2" options={tabs.map(([value, label]) => ({ value, label, count: items?.filter(VIEW[value]).length ?? 0 }))} />
          {list.isError ? (
            <p className="p-6 text-red-ink">{problemText(list.error, tx)}</p>
          ) : !shown ? (
            <Loading rows={8} />
          ) : shown.length === 0 ? (
            <Empty icon={CalendarX2} title={q ? tx("لا يوجد موعد بهذا الاسم في هذا اليوم.", "No booking with this name on this day.") : tx("لا توجد مواعيد هنا في هذا اليوم.", "No bookings here on this day.")} />
          ) : (
            <VisitTable
              items={shown}
              label={tx("المواعيد", "Bookings")}
              last="phone"
              onOpen={(a) => setOpen({ view: a.id })}
              action={(a) =>
                a.status === "booked" && day === today ? (
                  <Button size="sm" look="soft" className="relative z-10" busy={busyId === a.id} onClick={() => move(a.id, "arrived")}>
                    {tx("وصل", "Arrived")}
                  </Button>
                ) : (
                  <ChevronLeft className="ms-auto size-5 text-ink-3 ltr:-scale-x-100 @max-3xl:hidden" aria-hidden />
                )
              }
            />
          )}
        </Card>

        <div className={cx(splitSide, "max-side:-order-1")}>
          <Card>
            <MonthCalendar day={day} onChange={go} counts={counts} month={month} onMonth={setMonth} workDays={clinic.workDays} />
          </Card>
          <Card title={tx("أوقات فاضية", "Free times")} action={free.length > 0 && <span className="text-sm text-ink-3">{tx(`${free.length} متاح`, `${free.length} free`)}</span>} className="max-md:hidden">
            {slots.isPending ? (
              <p className="text-ink-3">{tx("لحظة", "One moment")}</p>
            ) : free.length === 0 ? (
              <p className="text-ink-2">{slots.data?.length ? tx("لا يوجد وقت فاضي في هذا اليوم.", "No free time on this day.") : tx("العيادة مغلقة في هذا اليوم.", "The clinic is closed on this day.")}</p>
            ) : (
              <div className="grid grid-cols-3 gap-2">
                {free.slice(0, 18).map((s) => (
                  <button key={s.startsAt} type="button" onClick={() => setOpen({ book: { startsAt: s.startsAt } })} aria-label={tx(`احجز ${f.time(s.startsAt)}`, `Book ${f.time(s.startsAt)}`)} className={chip(false, "min-h-10 tabular-nums hover:!border-brand hover:!text-brand-ink")}>
                    {f.time(s.startsAt)}
                  </button>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
      {viewed && <AppointmentDialog appointment={viewed} onClose={() => setOpen(null)} onPay={(pay) => setOpen({ pay })} onBook={(book) => setOpen({ book })} />}
      {open && "pay" in open && <InvoiceDialog id={open.pay} onClose={() => setOpen(null)} />}
      {open && "book" in open && <BookingDialog {...open.book} onClose={() => setOpen(null)} />}
    </div>
  );
}

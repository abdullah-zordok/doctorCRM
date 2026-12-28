import { CalendarPlus } from "lucide-react";
import { useState } from "react";
import { addDays, dayOf } from "../../shared/time.js";
import { displayPhone } from "../../shared/text.js";
import { useAppointments } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { TYPE, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { AppointmentDialog } from "../parts/appointment.js";
import { BookingDialog, type BookingStart } from "../parts/booking.js";
import { InvoiceDialog } from "../parts/invoice.js";
import { DayPicker } from "../parts/pickers.js";
import { DayStrip } from "../parts/strip.js";
import { AllergyTag, Button, cx, Empty, FileBlock, Loading, Ltr, StatusTag } from "../ui/kit.js";

export function AppointmentsPage() {
  const { tx, name } = useLang();
  const f = useFormat();
  const { clinic } = useSession();
  const today = dayOf(new Date());
  const [day, setDay] = useState(() => addDays(today, 0));
  const list = useAppointments(day, day);
  const [open, setOpen] = useState<{ view: string } | { pay: string } | { book: BookingStart } | null>(null);
  const items = list.isPlaceholderData ? undefined : list.data;
  const viewed = open && "view" in open ? items?.find((a) => a.id === open.view) : undefined;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-2xl font-semibold lg:text-3xl">{day === today ? tx("مواعيد اليوم", "Today's bookings") : f.dayLong(day)}</h1>
          <p className="text-ink-2">{f.hijri(day)}</p>
        </div>
        <div className="flex gap-2">
          {day !== today && <Button onClick={() => setDay(today)}>{tx("اليوم", "Today")}</Button>}
          <Button look="main" disabled={day < today} onClick={() => setOpen({ book: { day } })}>
            <CalendarPlus className="size-4.5" aria-hidden />
            {tx("موعد جديد", "New booking")}
          </Button>
        </div>
      </header>

      <div className="rounded-carton bg-carton p-2">
        <DayPicker key={day === today ? "today" : "other"} day={day} onChange={setDay} />
      </div>

      {list.isError ? (
        <p className="rounded-carton bg-carton p-6 text-red">{problemText(list.error, tx)}</p>
      ) : !items ? (
        <div className="rounded-carton bg-carton">
          <Loading rows={6} />
        </div>
      ) : (
        <>
          <DayStrip day={day} clinic={clinic} appointments={items} onOpen={(a) => setOpen({ view: a.id })} onBook={(startsAt) => setOpen({ book: { startsAt } })} />
          <section className="overflow-hidden rounded-carton bg-carton">
            {items.length === 0 ? (
              <Empty title={tx("لا توجد مواعيد في هذا اليوم.", "No bookings on this day.")} />
            ) : (
              <ul>
                {items.map((a) => {
                  const off = a.status === "cancelled" || a.status === "no_show";
                  return (
                    <li key={a.id} className="border-b border-line last:border-b-0">
                      <button type="button" onClick={() => setOpen({ view: a.id })} className="grid w-full grid-cols-[4.5rem_minmax(0,1fr)] items-center gap-x-4 gap-y-1 px-4 py-3 text-start hover:bg-ground/60 sm:px-5 lg:grid-cols-[5.5rem_minmax(0,1.6fr)_minmax(0,1fr)_9rem_8rem]">
                        <span className={cx("font-semibold", off && "text-ink-3")}>{f.time(a.startsAt)}</span>
                        <span className="min-w-0">
                          <span className="flex items-center gap-2">
                            <span className={cx("truncate font-medium", off && "text-ink-3 line-through")}>{name(a.patient)}</span>
                            <FileBlock no={a.patient.fileNo} />
                          </span>
                          <span className="mt-0.5 flex flex-wrap items-center gap-2">
                            <span className="lg:hidden">
                              <StatusTag status={a.status} />
                            </span>
                            <AllergyTag allergies={a.patient.allergies} />
                          </span>
                        </span>
                        <span className="truncate text-ink-2 max-lg:hidden">
                          {f.pair(TYPE[a.type])}
                          {a.note && `: ${a.note}`}
                        </span>
                        <span className="text-sm text-ink-2 max-lg:hidden">
                          <Ltr>{displayPhone(a.patient.phone)}</Ltr>
                        </span>
                        <span className="justify-self-end max-lg:hidden">
                          <StatusTag status={a.status} />
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </section>
        </>
      )}
      {viewed && <AppointmentDialog appointment={viewed} onClose={() => setOpen(null)} onPay={(pay) => setOpen({ pay })} onBook={(book) => setOpen({ book })} />}
      {open && "pay" in open && <InvoiceDialog id={open.pay} onClose={() => setOpen(null)} />}
      {open && "book" in open && <BookingDialog {...open.book} onClose={() => setOpen(null)} />}
    </div>
  );
}

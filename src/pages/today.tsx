import { CalendarPlus, UserRoundPlus } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link } from "react-router-dom";
import type { Appointment, Today } from "../../shared/types.js";
import { usePatient, useToday } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { METHOD, minutesSince, TYPE, useFormat, useNow } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { AppointmentDialog, useMove, useStartVisit } from "../parts/appointment.js";
import { BookingDialog, type BookingStart } from "../parts/booking.js";
import { InvoiceDialog } from "../parts/invoice.js";
import { DayStrip } from "../parts/strip.js";
import { AllergyTag, Button, buttonClass, cx, Empty, FileBlock, Loading, Money, StatusTag } from "../ui/kit.js";

type Open = { view: string } | { pay: string } | { book: BookingStart } | null;

export function TodayPage() {
  const { tx } = useLang();
  const f = useFormat();
  const { isDoctor, clinic } = useSession();
  const today = useToday();
  const [open, setOpen] = useState<Open>(null);
  const data = today.data;
  const viewed = open && "view" in open ? data?.appointments.find((a) => a.id === open.view) : undefined;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h1 className="text-2xl font-semibold lg:text-3xl">{f.dayLong(data?.day ?? new Date().toISOString().slice(0, 10))}</h1>
          <p className="text-ink-2">{data ? <DaySentence data={data} /> : f.hijri(new Date().toISOString().slice(0, 10))}</p>
        </div>
        <div className="flex gap-2 max-sm:w-full max-sm:[&>*]:flex-1">
          <Button onClick={() => setOpen({ book: { walkIn: true } })}>
            <UserRoundPlus className="size-4.5" aria-hidden />
            {tx("حضر بدون موعد", "Walk-in")}
          </Button>
          <Button look={isDoctor ? "line" : "main"} onClick={() => setOpen({ book: {} })}>
            <CalendarPlus className="size-4.5" aria-hidden />
            {tx("موعد جديد", "New booking")}
          </Button>
        </div>
      </header>

      {today.isError && !data ? (
        <div className="rounded-carton bg-carton p-6">
          <p className="mb-3 text-red">{problemText(today.error, tx)}</p>
          <Button onClick={() => void today.refetch()}>{tx("حاول مرة ثانية", "Try again")}</Button>
        </div>
      ) : !data ? (
        <div className="rounded-carton bg-carton">
          <Loading rows={7} />
        </div>
      ) : (
        <>
          <DayStrip day={data.day} clinic={clinic} appointments={data.appointments} onOpen={(a) => setOpen({ view: a.id })} onBook={(startsAt) => setOpen({ book: { startsAt } })} />
          {isDoctor ? <DoctorDay data={data} onOpen={setOpen} /> : <DeskDay data={data} onOpen={setOpen} />}
        </>
      )}

      {viewed && <AppointmentDialog appointment={viewed} onClose={() => setOpen(null)} onPay={(pay) => setOpen({ pay })} onBook={(book) => setOpen({ book })} />}
      {open && "pay" in open && <InvoiceDialog id={open.pay} onClose={() => setOpen(null)} />}
      {open && "book" in open && <BookingDialog {...open.book} onClose={() => setOpen(null)} />}
    </div>
  );
}

const pick = (data: Today, ...status: Appointment["status"][]) => data.appointments.filter((a) => status.includes(a.status));
const byArrival = (a: Appointment, b: Appointment) => (a.arrivedAt ?? a.startsAt).localeCompare(b.arrivedAt ?? b.startsAt);

function DaySentence({ data }: { data: Today }) {
  const { tx } = useLang();
  const f = useFormat();
  const waiting = pick(data, "arrived").length;
  const coming = pick(data, "booked").length;
  const parts = [
    waiting ? tx(`${waiting} في الانتظار`, `${waiting} waiting`) : tx("لا أحد في الانتظار", "No one waiting"),
    coming ? tx(`${coming} لم يصلوا بعد`, `${coming} not here yet`) : null,
    f.hijri(data.day)
  ];
  return <>{parts.filter(Boolean).join(f.sep)}</>;
}

/* The desk: who has to come, who is waiting, who has to pay. */

function DeskDay({ data, onOpen }: { data: Today; onOpen: (o: Open) => void }) {
  const { tx } = useLang();
  const f = useFormat();
  const now = useNow();
  const { move, busyId } = useMove();
  const waiting = pick(data, "arrived").sort(byArrival);
  const inside = pick(data, "in_visit");
  const paying = pick(data, "checkout");
  const coming = pick(data, "booked");
  const over = pick(data, "done", "no_show", "cancelled");
  const collected = data.collected.reduce((n, c) => n + c.amount, 0);

  return (
    <>
      <div className="grid items-start gap-4 lg:grid-cols-2 xl:grid-cols-3">
        <Column title={tx("لم يصلوا بعد", "Not here yet")} count={coming.length} className="max-lg:order-3">
          {coming.map((a) => {
            const late = minutesSince(a.startsAt, now);
            return (
              <Row
                key={a.id}
                a={a}
                onOpen={() => onOpen({ view: a.id })}
                info={
                  <>
                    <span className={cx("font-medium", late >= 10 ? "text-ink" : "text-ink-2")}>{f.time(a.startsAt)}</span>
                    {late >= 10 ? tx(`، متأخر ${f.minutes(late)}`, `, ${f.minutes(late)} late`) : `${f.sep}${f.pair(TYPE[a.type])}`}
                  </>
                }
                action={
                  <Button size="sm" look="soft" busy={busyId === a.id} onClick={() => move(a.id, "arrived")}>
                    {tx("وصل", "Arrived")}
                  </Button>
                }
              />
            );
          })}
          {coming.length === 0 && <li className="px-4 py-4 text-ink-2">{tx("كل المحجوزين وصلوا.", "Everyone booked has arrived.")}</li>}
        </Column>

        <Column title={tx("في الانتظار", "Waiting")} count={waiting.length} tone="wait" className="max-lg:order-2">
          {waiting.map((a, i) => (
            <Row
              key={a.id}
              a={a}
              onOpen={() => onOpen({ view: a.id })}
              info={
                <>
                  {tx("ينتظر منذ", "Waiting")} <span className="font-medium text-ink-2">{f.minutes(minutesSince(a.arrivedAt, now))}</span>
                </>
              }
              action={i === 0 ? <span className="text-sm font-medium text-ink-2">{tx("التالي", "Next")}</span> : null}
            />
          ))}
          {waiting.length === 0 && <li className="px-4 py-4 text-ink-2">{tx("لا أحد ينتظر الآن.", "No one is waiting.")}</li>}
        </Column>

        <div className="flex flex-col gap-4 max-lg:order-1 lg:max-xl:col-span-2 lg:max-xl:grid lg:max-xl:grid-cols-2 lg:max-xl:items-start">
          <Column title={tx("عند الطبيب", "With the doctor")} tone={inside.length ? "now" : "plain"}>
            {inside.map((a) => (
              <Row
                key={a.id}
                a={a}
                onOpen={() => onOpen({ view: a.id })}
                info={
                  <>
                    {tx("دخل منذ", "Inside for")} <span className="font-medium text-ink-2">{f.minutes(minutesSince(a.startedAt, now))}</span>
                  </>
                }
              />
            ))}
            {inside.length === 0 && <li className="px-4 py-4 text-ink-2">{tx("الغرفة فاضية.", "The room is free.")}</li>}
          </Column>
          <Column title={tx("عند المحاسبة", "At the desk")} count={paying.length} tone="desk">
            {paying.map((a) => (
              <Row
                key={a.id}
                a={a}
                onOpen={() => onOpen({ view: a.id })}
                info={a.followUpDays ? tx("يحتاج حجز مراجعة", "Needs a follow-up booking") : f.pair(TYPE[a.type])}
                action={
                  <Button size="sm" look="main" onClick={() => onOpen(a.invoiceId ? { pay: a.invoiceId } : { view: a.id })}>
                    {tx(`تحصيل ${f.money(a.due)}`, `Take ${f.money(a.due)}`)}
                  </Button>
                }
              />
            ))}
            {paying.length === 0 && <li className="px-4 py-4 text-ink-2">{tx("لا يوجد دفع معلّق اليوم.", "No one is waiting to pay.")}</li>}
          </Column>
        </div>
      </div>

      <section className="flex flex-wrap items-center gap-x-6 gap-y-1 rounded-carton bg-carton px-5 py-4">
        <h2 className="font-semibold">
          {tx("المحصّل اليوم", "Taken today")} <Money halalas={collected} />
        </h2>
        {data.collected.map((c) => (
          <span key={c.method} className="text-ink-2">
            {f.pair(METHOD[c.method])} <Money halalas={c.amount} />
          </span>
        ))}
      </section>

      {over.length > 0 && <Finished list={over} onOpen={onOpen} />}
    </>
  );
}

function Finished({ list, onOpen }: { list: Appointment[]; onOpen: (o: Open) => void }) {
  const { tx } = useLang();
  const f = useFormat();
  return (
    <details className="rounded-carton bg-carton">
      <summary className="flex min-h-13 items-center gap-2 px-5 font-semibold hover:bg-ground/60">
        {tx("انتهوا اليوم", "Finished today")}
        <span className="text-ink-3">{list.length}</span>
      </summary>
      <ul>
        {list.map((a) => (
          <Row key={a.id} a={a} onOpen={() => onOpen({ view: a.id })} info={<>{f.time(a.startsAt)}{f.sep}{f.pair(TYPE[a.type])}</>} action={a.due > 0 ? <span className="text-sm font-medium text-red">{tx("متبقي", "Owes")} <Money halalas={a.due} /></span> : <StatusTag status={a.status} />} />
        ))}
      </ul>
    </details>
  );
}

const TONE = { wait: "bg-wait", now: "bg-now", desk: "bg-desk", plain: "bg-foil" } as const;

function Column({ title, count, tone = "plain", className, children }: { title: string; count?: number; tone?: keyof typeof TONE; className?: string; children: ReactNode }) {
  return (
    <section className={cx("overflow-hidden rounded-carton bg-carton", className)}>
      <h2 className={cx("flex items-center justify-between px-4 py-2.5 font-semibold", TONE[tone])}>
        {title}
        {count !== undefined && count > 0 && <span>{count}</span>}
      </h2>
      <ul>{children}</ul>
    </section>
  );
}

function Row({ a, info, action, onOpen }: { a: Appointment; info: ReactNode; action?: ReactNode; onOpen: () => void }) {
  const { name } = useLang();
  const gone = a.status === "cancelled" || a.status === "no_show";
  return (
    <li className="flex items-center gap-2 border-b border-line pe-3 last:border-b-0 has-[>button:first-child:hover]:bg-ground/60">
      <button type="button" onClick={onOpen} className="min-w-0 flex-1 px-4 py-3 text-start">
        <span className="flex min-w-0 items-center gap-2">
          <span className={cx("truncate font-medium", gone && "text-ink-3 line-through")}>{name(a.patient)}</span>
          <FileBlock no={a.patient.fileNo} />
        </span>
        <span className="flex flex-wrap items-center gap-x-2 text-sm text-ink-3">
          <span>{info}</span>
          <AllergyTag allergies={a.patient.allergies} />
        </span>
      </button>
      {action}
    </li>
  );
}

/* The doctor: one person now, and the line behind them. */

function DoctorDay({ data, onOpen }: { data: Today; onOpen: (o: Open) => void }) {
  const { tx } = useLang();
  const f = useFormat();
  const now = useNow();
  const { start, busyId } = useStartVisit();
  const inside = pick(data, "in_visit")[0];
  const waiting = pick(data, "arrived").sort(byArrival);
  const coming = pick(data, "booked");
  const over = pick(data, "checkout", "done", "no_show");
  const focus = inside ?? waiting[0];
  const line = inside ? waiting : waiting.slice(1);

  return (
    <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1.5fr)_minmax(19rem,1fr)]">
      {focus ? (
        <FocusCard key={focus.id} a={focus} onOpen={() => onOpen({ view: focus.id })} />
      ) : (
        <section className="rounded-carton bg-carton py-8">
          <Empty title={coming[0] ? tx(`لا أحد في الانتظار. الموعد القادم ${f.time(coming[0].startsAt)}.`, `No one is waiting. The next booking is at ${f.time(coming[0].startsAt)}.`) : tx("انتهى مرضى اليوم.", "No more patients today.")} />
        </section>
      )}
      <div className="flex flex-col gap-4">
        <Column title={tx("في الانتظار", "Waiting")} count={line.length} tone="wait">
          {line.map((a) => (
            <Row
              key={a.id}
              a={a}
              onOpen={() => onOpen({ view: a.id })}
              info={
                <>
                  {f.minutes(minutesSince(a.arrivedAt, now))}{f.sep}{f.pair(TYPE[a.type])}
                </>
              }
              action={
                inside ? null : (
                  <Button size="sm" look="soft" busy={busyId === a.id} onClick={() => start({ appointmentId: a.id })}>
                    {tx("أدخله", "Call in")}
                  </Button>
                )
              }
            />
          ))}
          {line.length === 0 && <li className="px-4 py-4 text-ink-2">{tx("لا يوجد أحد آخر.", "No one else.")}</li>}
        </Column>
        <Column title={tx("لم يصلوا بعد", "Not here yet")} count={coming.length}>
          {coming.slice(0, 6).map((a) => (
            <Row key={a.id} a={a} onOpen={() => onOpen({ view: a.id })} info={<>{f.time(a.startsAt)}{f.sep}{f.pair(TYPE[a.type])}</>} />
          ))}
          {coming.length > 6 && <li className="px-4 py-3 text-ink-2">{tx(`و${coming.length - 6} غيرهم`, `and ${coming.length - 6} more`)}</li>}
          {coming.length === 0 && <li className="px-4 py-4 text-ink-2">{tx("لا يوجد أحد.", "No one.")}</li>}
        </Column>
        {over.length > 0 && <Finished list={over} onOpen={onOpen} />}
      </div>
    </div>
  );
}

function FocusCard({ a, onOpen }: { a: Appointment; onOpen: () => void }) {
  const { tx, name } = useLang();
  const f = useFormat();
  const now = useNow();
  const { start, busyId } = useStartVisit();
  const file = usePatient(a.patient.id);
  const last = file.data?.visits.find((v) => v.signedAt);
  const drugs = last?.prescriptions.filter((r) => !r.voidedAt).flatMap((r) => r.items.map((i) => i.drug)) ?? [];
  const inside = a.status === "in_visit";
  return (
    <section className="overflow-hidden rounded-carton bg-carton">
      <div className="flex items-center justify-between bg-now px-5 py-2.5 font-semibold sm:px-7">
        <h2>{inside ? tx("عندك الآن", "With you now") : tx("التالي", "Next")}</h2>
        <span className="font-medium">
          {inside ? tx(`منذ ${f.minutes(minutesSince(a.startedAt, now))}`, `for ${f.minutes(minutesSince(a.startedAt, now))}`) : tx(`ينتظر منذ ${f.minutes(minutesSince(a.arrivedAt, now))}`, `waiting ${f.minutes(minutesSince(a.arrivedAt, now))}`)}
        </span>
      </div>
      <div className="flex flex-col gap-6 p-5 sm:p-7">
        <div className="flex flex-col items-start gap-3">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <p className="text-3xl leading-tight font-semibold sm:text-4xl">{name(a.patient)}</p>
            <FileBlock no={a.patient.fileNo} className="!px-2.5 !py-1 !text-lg" />
          </div>
          <p className="text-lg text-ink-2">
            {f.gender(a.patient.gender)}{f.sep}{f.age(a.patient.birthDate)}{f.sep}{f.pair(TYPE[a.type])}
            {a.note && <span className="text-ink">: {a.note}</span>}
          </p>
          <AllergyTag allergies={a.patient.allergies} full />
        </div>
        {file.isPending ? (
          <div className="max-sm:order-3">
            <Loading rows={2} />
          </div>
        ) : (
          <dl className="grid gap-x-8 gap-y-4 border-t border-line pt-5 max-sm:order-3 sm:grid-cols-2">
            {(file.data?.patient.conditions.length ?? 0) > 0 && (
              <div className="sm:col-span-2">
                <dt className="text-sm text-ink-3">{tx("أمراض مزمنة", "Long-term conditions")}</dt>
                <dd className="text-lg">{file.data?.patient.conditions.join(f.sep)}</dd>
              </div>
            )}
            {last ? (
              <>
                <div>
                  <dt className="text-sm text-ink-3">
                    {tx("آخر زيارة", "Last visit")}{f.sep}{f.date(last.startedAt)}
                  </dt>
                  <dd className="text-lg">{last.diagnosis}</dd>
                </div>
                {drugs.length > 0 && (
                  <div>
                    <dt className="text-sm text-ink-3">{tx("الأدوية وقتها", "Prescribed then")}</dt>
                    <dd className="text-lg">
                      <bdi>{drugs.join(f.sep)}</bdi>
                    </dd>
                  </div>
                )}
              </>
            ) : (
              <p className="text-ink-2">{tx("هذه أول زيارة للعيادة.", "First visit to the clinic.")}</p>
            )}
          </dl>
        )}
        <div className="flex flex-wrap gap-2">
          {inside && a.visitId ? (
            <Link to={`/visits/${a.visitId}`} className={buttonClass({ look: "main", size: "lg" })}>
              {tx("أكمل الزيارة", "Continue the visit")}
            </Link>
          ) : (
            <Button look="main" size="lg" busy={busyId === a.id} onClick={() => start({ appointmentId: a.id })}>
              {tx("ابدأ الزيارة", "Start the visit")}
            </Button>
          )}
          <Button size="lg" onClick={onOpen}>
            {tx("تفاصيل الموعد", "Booking details")}
          </Button>
        </div>
      </div>
    </section>
  );
}

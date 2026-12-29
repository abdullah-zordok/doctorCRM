import { CalendarCheck, CalendarClock, CalendarPlus, CircleCheckBig, Hourglass, Play, UserRoundPlus, Wallet } from "lucide-react";
import { type ReactNode, useState } from "react";
import { Link } from "react-router-dom";
import { minuteOf } from "../../shared/time.js";
import type { Appointment, Today } from "../../shared/types.js";
import { usePatient, useToday } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { METHOD, minutesSince, TYPE, useFormat, useNow } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { AppointmentDialog, useMove, useStartVisit } from "../parts/appointment.js";
import { BookingDialog, type BookingStart } from "../parts/booking.js";
import { DaySummary } from "../parts/day-summary.js";
import { InvoiceDialog } from "../parts/invoice.js";
import { VisitTable } from "../parts/visit-table.js";
import { AllergyTag, Avatar, BigMoney, Button, buttonClass, Card, cx, Empty, FileNo, Loading, Money, PageHead, PersonLine, pill, split, splitSide, Stat, Stats, Tabs } from "../ui/kit.js";

type Open = { view: string } | { pay: string } | { book: BookingStart } | null;

export function TodayPage() {
  const { tx, name } = useLang();
  const f = useFormat();
  const { user, isDoctor } = useSession();
  const today = useToday();
  const [open, setOpen] = useState<Open>(null);
  const data = today.data;
  const viewed = open && "view" in open ? data?.appointments.find((a) => a.id === open.view) : undefined;
  const day = data?.day ?? new Date().toISOString().slice(0, 10);
  const morning = minuteOf(new Date()) < 12 * 60;
  const hello = morning ? tx("صباح الخير", "Good morning") : tx("مساء الخير", "Good evening");

  return (
    <div className="flex flex-col gap-5">
      <PageHead title={`${hello}${f.sep}${name(user)}`} sub={`${f.dayLong(day)}${f.sep}${f.hijri(day)}`}>
        <Button onClick={() => setOpen({ book: { walkIn: true } })}>
          <UserRoundPlus className="size-4.5" aria-hidden />
          {tx("حضر بدون موعد", "Walk-in")}
        </Button>
        <Button look="main" onClick={() => setOpen({ book: {} })}>
          <CalendarPlus className="size-4.5" aria-hidden />
          {tx("موعد جديد", "New booking")}
        </Button>
      </PageHead>

      {today.isError && !data ? (
        <Card>
          <p className="mb-3 text-red-ink">{problemText(today.error, tx)}</p>
          <Button onClick={() => void today.refetch()}>{tx("حاول مرة ثانية", "Try again")}</Button>
        </Card>
      ) : !data ? (
        <Card flush>
          <Loading rows={8} />
        </Card>
      ) : isDoctor ? (
        <DoctorDay data={data} onOpen={setOpen} />
      ) : (
        <DeskDay data={data} onOpen={setOpen} />
      )}

      {viewed && <AppointmentDialog appointment={viewed} onClose={() => setOpen(null)} onPay={(pay) => setOpen({ pay })} onBook={(book) => setOpen({ book })} />}
      {open && "pay" in open && <InvoiceDialog id={open.pay} onClose={() => setOpen(null)} />}
      {open && "book" in open && <BookingDialog {...open.book} onClose={() => setOpen(null)} />}
    </div>
  );
}

const pick = (data: Today, ...status: Appointment["status"][]) => data.appointments.filter((a) => status.includes(a.status));
const byArrival = (a: Appointment, b: Appointment) => (a.arrivedAt ?? a.startsAt).localeCompare(b.arrivedAt ?? b.startsAt);

/** The parts of the day both roles count from. */
function useDay(data: Today) {
  const now = useNow();
  const waiting = pick(data, "arrived").sort(byArrival);
  const coming = pick(data, "booked");
  return {
    now,
    waiting,
    coming,
    inside: pick(data, "in_visit"),
    paying: pick(data, "checkout"),
    over: pick(data, "done", "no_show", "cancelled"),
    late: coming.filter((a) => minutesSince(a.startsAt, now) >= 10).length,
    longest: waiting[0] ? minutesSince(waiting[0].arrivedAt, now) : 0,
    collected: data.collected.reduce((n, c) => n + c.amount, 0)
  };
}

const Layout = ({ main, side }: { main: ReactNode; side: ReactNode }) => (
  <div className={split}>
    <div className="flex min-w-0 flex-col gap-5">{main}</div>
    <div className={splitSide}>{side}</div>
  </div>
);

/* The desk: who has to come, who is waiting, who has to pay. */

type DeskTab = "now" | "coming" | "waiting" | "paying" | "over";

function DeskDay({ data, onOpen }: { data: Today; onOpen: (o: Open) => void }) {
  const { tx } = useLang();
  const f = useFormat();
  const d = useDay(data);
  const { move, busyId } = useMove();
  const [tab, setTab] = useState<DeskTab>("now");
  const lists: Record<DeskTab, Appointment[]> = { now: [...d.paying, ...d.inside, ...d.waiting, ...d.coming], coming: d.coming, waiting: d.waiting, paying: d.paying, over: d.over };
  const empty: Record<DeskTab, string> = {
    now: tx("انتهى مرضى اليوم.", "No more patients today."),
    coming: tx("كل المحجوزين وصلوا.", "Everyone booked has arrived."),
    waiting: tx("لا أحد ينتظر الآن.", "No one is waiting."),
    paying: tx("لا يوجد دفع معلّق اليوم.", "No one is waiting to pay."),
    over: tx("لم ينته أحد بعد.", "No one has finished yet.")
  };
  const unpaid = d.paying.reduce((n, a) => n + a.due, 0);

  const action = (a: Appointment) => {
    if (a.status === "booked") {
      return (
        <Button size="sm" look="soft" className="relative z-10" busy={busyId === a.id} onClick={() => move(a.id, "arrived")}>
          {tx("وصل", "Arrived")}
        </Button>
      );
    }
    if (a.due > 0 && a.invoiceId) {
      return (
        <Button size="sm" look={a.status === "checkout" ? "main" : "line"} className="relative z-10" onClick={() => onOpen({ pay: a.invoiceId ?? "" })}>
          {tx(`تحصيل ${f.money(a.due)}`, `Take ${f.money(a.due)}`)}
        </Button>
      );
    }
    return null;
  };

  return (
    <>
      <Stats>
        <Stat icon={CalendarClock} tone="mute" label={tx("لم يصلوا بعد", "Not here yet")} value={d.coming.length} note={d.late ? tx(`تأخر ${d.late} عن الموعد`, `${d.late} past their time`) : tx("لا أحد متأخر", "No one is late")} />
        <Stat icon={Hourglass} tone="wait" label={tx("في الانتظار", "Waiting")} value={d.waiting.length} note={d.waiting.length ? tx(`أطول انتظار ${f.minutes(d.longest)}`, `Longest wait ${f.minutes(d.longest)}`) : tx("لا أحد ينتظر", "No one waiting")} />
        <Stat icon={Wallet} tone="desk" label={tx("عند المحاسبة", "At the desk")} value={d.paying.length} note={unpaid ? tx(`المطلوب ${f.money(unpaid)}`, `${f.money(unpaid)} to collect`) : tx("لا يوجد دفع معلّق", "Nothing to collect")} />
        <Stat icon={CircleCheckBig} tone="done" label={tx("المحصّل اليوم", "Taken today")} value={<BigMoney halalas={d.collected} />} note={tx(`انتهى ${d.over.length} اليوم`, `${d.over.length} finished today`)} />
      </Stats>
      <Layout
        main={
          <Card flush className="flex-1">
            <Tabs
              label={tx("مرضى اليوم", "Today's patients")}
              value={tab}
              onChange={setTab}
              className="pt-1"
              options={[
                { value: "now", label: tx("الباقون اليوم", "Left today"), count: lists.now.length },
                { value: "coming", label: tx("لم يصلوا بعد", "Not here yet"), count: d.coming.length },
                { value: "waiting", label: tx("في الانتظار", "Waiting"), count: d.waiting.length },
                { value: "paying", label: tx("عند المحاسبة", "At the desk"), count: d.paying.length },
                { value: "over", label: tx("انتهوا", "Finished"), count: d.over.length }
              ]}
            />
            {lists[tab].length === 0 ? <Empty icon={CalendarCheck} title={empty[tab]} /> : <VisitTable items={lists[tab]} label={tx("مرضى اليوم", "Today's patients")} last="since" onOpen={(a) => onOpen({ view: a.id })} action={action} />}
          </Card>
        }
        side={
          <>
            <Card title={tx("عند الطبيب", "With the doctor")}>
              {d.inside.length === 0 && <p className="text-ink-2">{d.waiting[0] ? tx("الغرفة فاضية، والتالي في الانتظار.", "The room is free, and the next patient is waiting.") : tx("الغرفة فاضية.", "The room is free.")}</p>}
              {d.inside.map((a) => (
                <button key={a.id} type="button" onClick={() => onOpen({ view: a.id })} className="-mx-2 flex w-[calc(100%+1rem)] items-center justify-between gap-3 rounded-field px-2 py-1.5 text-start hover:bg-ground">
                  <PersonLine patient={a.patient}>{f.pair(TYPE[a.type])}{f.sep}{tx(`دخل منذ ${f.minutes(minutesSince(a.startedAt, d.now))}`, `inside ${f.minutes(minutesSince(a.startedAt, d.now))}`)}</PersonLine>
                </button>
              ))}
            </Card>
            <Taken data={data} total={d.collected} />
            <DaySummary appointments={data.appointments} />
          </>
        }
      />
    </>
  );
}

function Taken({ data, total }: { data: Today; total: number }) {
  const { tx } = useLang();
  const f = useFormat();
  const most = Math.max(1, ...data.collected.map((c) => c.amount));
  return (
    <Card title={tx("كيف دفعوا اليوم", "Paid today by")} action={total > 0 && <Money halalas={total} className="font-semibold" />}>
      {data.collected.length === 0 && <p className="text-ink-2">{tx("لم يُستلم مبلغ بعد.", "Nothing taken yet.")}</p>}
      <ul className="flex flex-col gap-3">
        {data.collected.map((c) => (
          <li key={c.method}>
            <span className="flex justify-between gap-3">
              <span className="text-ink-2">{f.pair(METHOD[c.method])}</span>
              <Money halalas={c.amount} className="font-medium" />
            </span>
            <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-mute">
              <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(2, (c.amount / most) * 100)}%` }} />
            </span>
          </li>
        ))}
      </ul>
    </Card>
  );
}

/* The doctor: one person now, and the line behind them. */

type DoctorTab = "left" | "waiting" | "coming" | "over";

function DoctorDay({ data, onOpen }: { data: Today; onOpen: (o: Open) => void }) {
  const { tx } = useLang();
  const f = useFormat();
  const d = useDay(data);
  const { start, busyId } = useStartVisit();
  const [tab, setTab] = useState<DoctorTab>("left");
  const inside = d.inside[0];
  const focus = inside ?? d.waiting[0];
  const line = inside ? d.waiting : d.waiting.slice(1);
  const seen = pick(data, "checkout", "done");
  const missed = pick(data, "no_show").length;
  const lists: Record<DoctorTab, Appointment[]> = { left: [...line, ...d.coming], waiting: line, coming: d.coming, over: [...seen, ...pick(data, "no_show")] };
  const empty: Record<DoctorTab, string> = {
    left: tx("لا يوجد مرضى آخرون اليوم.", "No other patients today."),
    waiting: tx("لا يوجد أحد آخر في الانتظار.", "No one else is waiting."),
    coming: tx("كل المحجوزين وصلوا.", "Everyone booked has arrived."),
    over: tx("لم ينته أحد بعد.", "No one has finished yet.")
  };
  const booked = data.appointments.filter((a) => a.status !== "cancelled").length;

  return (
    <>
      <Stats>
        <Stat icon={Hourglass} tone="wait" label={tx("في الانتظار", "Waiting")} value={d.waiting.length} note={d.waiting.length ? tx(`أطول انتظار ${f.minutes(d.longest)}`, `Longest wait ${f.minutes(d.longest)}`) : tx("لا أحد ينتظر", "No one waiting")} />
        <Stat icon={CalendarClock} tone="brand" label={tx("مواعيد اليوم", "Today's bookings")} value={booked} note={tx(`لم يصل ${d.coming.length} بعد`, `${d.coming.length} not here yet`)} />
        <Stat icon={CircleCheckBig} tone="done" label={tx("زيارات انتهت", "Visits finished")} value={seen.length} note={missed ? tx(`لم يحضر ${missed}`, `${missed} did not come`) : tx("كلهم حضروا", "Everyone came")} />
        <Stat icon={Wallet} tone="desk" label={tx("المحصّل اليوم", "Taken today")} value={<BigMoney halalas={d.collected} />} note={d.paying.length ? tx(`عند المحاسبة ${d.paying.length}`, `${d.paying.length} at the desk`) : tx("لا يوجد دفع معلّق", "Nothing to collect")} />
      </Stats>
      <Layout
        main={
          <>
            {focus ? (
              <FocusCard key={focus.id} a={focus} onOpen={() => onOpen({ view: focus.id })} />
            ) : (
              <Card flush>
                <Empty icon={CalendarCheck} title={d.coming[0] ? tx(`لا أحد في الانتظار. الموعد القادم ${f.time(d.coming[0].startsAt)}.`, `No one is waiting. The next booking is at ${f.time(d.coming[0].startsAt)}.`) : tx("انتهى مرضى اليوم.", "No more patients today.")} />
              </Card>
            )}
            <Card flush className="flex-1">
              <Tabs
                label={tx("مرضى اليوم", "Today's patients")}
                value={tab}
                onChange={setTab}
                className="pt-1"
                options={[
                  { value: "left", label: tx("الباقون اليوم", "Left today"), count: lists.left.length },
                  { value: "waiting", label: tx("في الانتظار", "Waiting"), count: line.length },
                  { value: "coming", label: tx("لم يصلوا بعد", "Not here yet"), count: d.coming.length },
                  { value: "over", label: tx("انتهوا", "Finished"), count: lists.over.length }
                ]}
              />
              {lists[tab].length === 0 ? (
                <Empty icon={CalendarCheck} title={empty[tab]} />
              ) : (
                <VisitTable
                  items={lists[tab]}
                  label={tx("مرضى اليوم", "Today's patients")}
                  last="since"
                  onOpen={(a) => onOpen({ view: a.id })}
                  action={(a) =>
                    a.status === "arrived" && !inside ? (
                      <Button size="sm" look="soft" className="relative z-10" busy={busyId === a.id} onClick={() => start({ appointmentId: a.id })}>
                        <Play className="flip-rtl size-4" aria-hidden />
                        {tx("أدخله", "Call in")}
                      </Button>
                    ) : null
                  }
                />
              )}
            </Card>
          </>
        }
        side={
          <>
            <DaySummary appointments={data.appointments} />
            <Card title={tx("آخر من رأيت اليوم", "Seen today")}>
              {seen.length === 0 && <p className="text-ink-2">{tx("لم تنتهِ زيارة بعد.", "No visit is finished yet.")}</p>}
              <ul className="-mx-2 -mb-2 flex flex-col">
                {seen
                  .filter((a) => a.visitId)
                  .sort((a, b) => (b.startedAt ?? "").localeCompare(a.startedAt ?? ""))
                  .slice(0, 5)
                  .map((a) => (
                    <li key={a.id}>
                      <Link to={`/visits/${a.visitId}`} className="flex items-center justify-between gap-3 rounded-field px-2 py-2 hover:bg-ground">
                        <PersonLine patient={a.patient}>{f.pair(TYPE[a.type])}{a.startedAt && `${f.sep}${f.time(a.startedAt)}`}</PersonLine>
                        <span className="text-sm font-medium whitespace-nowrap text-brand-ink">{tx("الزيارة", "Visit")}</span>
                      </Link>
                    </li>
                  ))}
              </ul>
            </Card>
          </>
        }
      />
    </>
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
  const spent = f.minutes(minutesSince(inside ? a.startedAt : a.arrivedAt, now));
  return (
    <Card flush className="overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-x-6 gap-y-4 bg-brand-soft px-5 py-5 sm:px-6">
        <div className="flex min-w-0 items-center gap-4">
          <Avatar id={a.patient.id} name={name(a.patient)} className="size-15 !bg-card text-lg" />
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
              <h2 className="text-xl leading-snug font-bold">{name(a.patient)}</h2>
              <span className={cx(pill, inside ? "bg-brand text-white" : "bg-wait-soft text-wait-ink")}>{inside ? tx(`عندك منذ ${spent}`, `With you for ${spent}`) : tx(`التالي، ينتظر منذ ${spent}`, `Next, waiting ${spent}`)}</span>
            </div>
            <p className="text-ink-2">
              <FileNo no={a.patient.fileNo} />{f.sep}{f.gender(a.patient.gender)}{f.sep}{f.age(a.patient.birthDate)}{f.sep}{f.pair(TYPE[a.type])}{a.note && `: ${a.note}`}
            </p>
          </div>
        </div>
        <div className="flex gap-2.5 max-sm:w-full max-sm:[&>*]:flex-1 max-sm:[&>*]:px-2">
          <Button onClick={onOpen}>{tx("تفاصيل الموعد", "Booking details")}</Button>
          {inside && a.visitId ? (
            <Link to={`/visits/${a.visitId}`} className={buttonClass({ look: "main" })}>
              {tx("أكمل الزيارة", "Continue the visit")}
            </Link>
          ) : (
            <Button look="main" busy={busyId === a.id} onClick={() => start({ appointmentId: a.id })}>
              <Play className="flip-rtl size-4" aria-hidden />
              {tx("ابدأ الزيارة", "Start the visit")}
            </Button>
          )}
        </div>
      </div>
      <dl className="grid gap-x-6 gap-y-4 px-5 py-4 sm:grid-cols-2 sm:px-6 lg:grid-cols-4">
        <Fact label={tx("الحساسية", "Allergies")}>{a.patient.allergies.length ? <AllergyTag allergies={a.patient.allergies} /> : tx("لا توجد", "None recorded")}</Fact>
        <Fact label={tx("أمراض مزمنة", "Long-term conditions")}>{file.data ? file.data.patient.conditions.join(f.sep) || tx("لا توجد", "None recorded") : "…"}</Fact>
        <Fact label={tx("آخر زيارة", "Last visit")}>
          {!file.data ? "…" : last ? (
            <>
              {last.diagnosis}
              <span className="block text-sm text-ink-3">{f.date(last.startedAt)}</span>
            </>
          ) : (
            tx("هذه أول زيارة", "This is the first visit")
          )}
        </Fact>
        <Fact label={tx("الأدوية وقتها", "Prescribed then")}>{!file.data ? "…" : drugs.length ? <bdi>{drugs.join(f.sep)}</bdi> : tx("بدون وصفة", "No prescription")}</Fact>
      </dl>
    </Card>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-sm text-ink-3">{label}</dt>
    <dd className="font-medium">{children}</dd>
  </div>
);

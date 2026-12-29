import { ChevronDown, Hourglass, Stethoscope, UserRoundPlus, Wallet } from "lucide-react";
import { useState } from "react";
import type { Report } from "../../shared/types.js";
import { formatRiyals } from "../../shared/money.js";
import { useReport } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { arCount, METHOD, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { BigMoney, Card, Choice, cx, Loading, Ltr, Money, PageHead, Stat, Stats, table as t } from "../ui/kit.js";

export default function ReportsPage() {
  const { tx } = useLang();
  const f = useFormat();
  const [days, setDays] = useState<"7" | "30">("30");
  const report = useReport(days === "7" ? 7 : 30);
  const r = report.data;
  return (
    <div className="flex flex-col gap-5">
      <PageHead title={tx("التقارير", "Reports")} sub={r && `${f.date(`${r.from}T09:00:00Z`)} ${tx("إلى", "to")} ${f.date(`${r.to}T09:00:00Z`)}`}>
        <Choice hideLabel label={tx("الفترة", "Period")} value={days} onChange={setDays} options={[{ value: "7", label: tx("آخر 7 أيام", "Last 7 days") }, { value: "30", label: tx("آخر 30 يومًا", "Last 30 days") }]} />
      </PageHead>
      {report.isError && !r ? (
        <Card>
          <p className="text-red-ink">{problemText(report.error, tx)}</p>
        </Card>
      ) : !r ? (
        <Card flush>
          <Loading rows={9} />
        </Card>
      ) : (
        <Body r={r} fading={report.isPlaceholderData} />
      )}
    </div>
  );
}

function Body({ r, fading }: { r: Report; fading: boolean }) {
  const { tx } = useLang();
  const f = useFormat();
  const worked = r.days.filter((d) => d.visits > 0).length;
  const perDay = worked ? Math.round(r.visits / worked) : 0;
  return (
    <div className={cx("flex flex-col gap-5 transition-opacity", fading && "opacity-60")}>
      <Stats>
        <Stat icon={Wallet} tone="done" label={tx("المحصّل", "Money taken")} value={<BigMoney halalas={r.collected} />} note={r.visits > 0 && tx(`متوسط ${f.money(Math.round(r.collected / r.visits / 100) * 100)} للزيارة`, `${f.money(Math.round(r.collected / r.visits / 100) * 100)} per visit`)} />
        <Stat icon={Stethoscope} tone="brand" label={tx("الزيارات", "Visits")} value={r.visits} note={tx(`متوسط ${perDay} في يوم العمل`, `${perDay} per working day`)} />
        <Stat icon={UserRoundPlus} tone="desk" label={tx("مرضى جدد", "New patients")} value={r.newPatients} note={tx("سُجّلوا في هذه الفترة", "Registered in this period")} />
        <Stat icon={Hourglass} tone="wait" label={tx("الانتظار المعتاد", "Usual wait")} value={r.waitMinutes === null ? tx("لا يوجد", "None") : f.minutes(r.waitMinutes)} note={tx("من الوصول إلى الدخول", "From arriving to going in")} />
      </Stats>
      <div className="grid gap-5 lg:grid-cols-2">
        <Columns title={tx("المحصّل كل يوم", "Taken per day")} days={r.days.map((d) => ({ day: d.day, value: d.collected / 100 }))} show={(v) => f.money(Math.round(v * 100))} />
        <Columns title={tx("الزيارات كل يوم", "Visits per day")} days={r.days.map((d) => ({ day: d.day, value: d.visits }))} show={(v) => tx(arCount(v, "زيارة واحدة", "زيارتان", "زيارات", "زيارة"), `${v} visits`)} whole />
      </div>
      <div className="grid gap-5 lg:grid-cols-3">
        <Methods r={r} />
        <Attendance r={r} />
        <Card title={tx("المتبقي على كل المرضى", "Owed by all patients")}>
          <p className="text-[1.75rem] leading-tight font-bold">
            <BigMoney halalas={r.due} />
          </p>
          <p className="mt-2 text-ink-2">{tx("من كل الفواتير حتى اليوم. التفاصيل والتحصيل في صفحة الحسابات.", "Across every bill to date. See and collect it in Accounts.")}</p>
        </Card>
      </div>
      <details className="group overflow-hidden rounded-card border border-line bg-card shadow-card">
        <summary className="flex min-h-15 list-none items-center justify-between gap-2 px-5 text-title font-semibold hover:bg-ground sm:px-6">
          {tx("الأرقام يومًا بيوم", "The numbers day by day")}
          <ChevronDown className="size-5 text-ink-3 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <table className="w-full border-t border-line text-start">
          <thead className={t.head.replace(" @max-3xl:sr-only", "")}>
            <tr>
              {[tx("اليوم", "Day"), tx("الزيارات", "Visits"), tx("المحصّل", "Money taken")].map((h) => (
                <th key={h} scope="col" className={t.th}>
                  {h}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {[...r.days].reverse().map((d) => (
              <tr key={d.day} className="border-b border-line last:border-b-0">
                <th scope="row" className="px-3 py-2.5 ps-6 text-start font-normal">
                  {f.dayLong(d.day)}
                </th>
                <td className="px-3 py-2.5">{d.visits}</td>
                <td className="px-3 py-2.5 pe-6">
                  <Money halalas={d.collected} />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </details>
    </div>
  );
}

/** A round top for the scale: 1, 2 or 5 times a power of ten. */
function niceTop(max: number, whole?: boolean): number {
  if (max <= 0) return whole ? 2 : 100;
  const unit = 10 ** Math.floor(Math.log10(max));
  const top = [1, 1.2, 1.6, 2, 4, 6, 8, 10].map((n) => n * unit).find((n) => n >= max) ?? max;
  return whole ? Math.max(2, Math.ceil(top / 2) * 2) : top;
}

function Columns({ title, days, show, whole }: { title: string; days: { day: string; value: number }[]; show: (v: number) => string; whole?: boolean }) {
  const { tx } = useLang();
  const f = useFormat();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...days.map((d) => d.value));
  const best = days.findIndex((d) => d.value === max && max > 0);
  const top = niceTop(max, whole);
  const shown = active ?? best;
  const picked = days[shown];
  const every = days.length > 7 ? 7 : 1;
  return (
    <figure className="rounded-card border border-line bg-card p-5 shadow-card sm:p-6">
      <figcaption className="mb-5 flex min-h-7 flex-wrap items-baseline justify-between gap-x-4">
        <h2 className="text-title font-semibold">{title}</h2>
        <span aria-live="polite" className="text-sm text-ink-2">
          {picked && (
            <>
              {active === null && `${tx("الأعلى", "Highest")}: `}
              <strong className="font-semibold text-ink">{show(picked.value)}</strong>
              {f.sep}
              {f.dayLong(picked.day)}
            </>
          )}
        </span>
      </figcaption>
      <div className="grid grid-cols-[auto_minmax(0,1fr)] gap-x-3">
        <div className="relative w-10 text-end text-xs text-ink-3" aria-hidden>
          {[1, 0.5, 0].map((s) => (
            <span key={s} className="absolute end-0 -translate-y-1/2 leading-none" style={{ top: `${(1 - s) * 100}%` }}>
              {whole ? top * s : formatRiyals(top * s * 100).replace(/\.00$/, "")}
            </span>
          ))}
        </div>
        <div className="relative h-52" onPointerLeave={() => setActive(null)}>
          {[0, 50, 100].map((y) => (
            <span key={y} aria-hidden className="absolute inset-x-0 h-px bg-line" style={{ top: `${y}%` }} />
          ))}
          <div className="absolute inset-0 flex" role="group" aria-label={title}>
            {days.map((d, i) => (
              <button key={d.day} type="button" aria-label={`${f.dayLong(d.day)}: ${show(d.value)}`} onPointerEnter={() => setActive(i)} onFocus={() => setActive(i)} onBlur={() => setActive(null)} className="flex h-full min-w-0 flex-1 items-end justify-center px-px">
                {d.value > 0 && <span className={cx("w-full max-w-7 rounded-t-[4px] transition-[height,background-color] duration-300", shown === i ? "bg-brand-deep" : "bg-[#5b8df6]")} style={{ height: `${Math.max(1.5, (d.value / top) * 100)}%` }} />}
              </button>
            ))}
          </div>
        </div>
        <span />
        <div className="flex pt-2.5 text-xs text-ink-3" aria-hidden>
          {days.map((d, i) => (
            <span key={d.day} className="relative h-4 min-w-0 flex-1">
              {(days.length - 1 - i) % every === 0 && <span className={cx("absolute whitespace-nowrap", every > 1 && (days.length - 1 - i) % 14 !== 0 && "max-sm:hidden", every > 1 && i === days.length - 1 ? "end-0" : "start-1/2 ltr:-translate-x-1/2 rtl:translate-x-1/2")}>{every === 1 ? f.dayShort(d.day) : f.dayMonth(d.day)}</span>}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}

const Bar = ({ share }: { share: number }) => (
  <span aria-hidden className="mt-1.5 block h-2 overflow-hidden rounded-full bg-mute">
    <span className="block h-full rounded-full bg-brand" style={{ width: `${Math.max(1, share * 100)}%` }} />
  </span>
);

function Methods({ r }: { r: Report }) {
  const { tx } = useLang();
  const f = useFormat();
  const all = Math.max(1, r.methods.reduce((n, m) => n + m.amount, 0));
  return (
    <Card title={tx("كيف دفع المرضى", "How patients paid")}>
      {r.methods.length === 0 && <p className="text-ink-2">{tx("لا توجد دفعات في هذه الفترة.", "No payments in this period.")}</p>}
      <ul className="flex flex-col gap-3.5">
        {r.methods.map((m) => (
          <li key={m.method}>
            <span className="flex justify-between gap-3">
              <span className="text-ink-2">{f.pair(METHOD[m.method])}</span>
              <span>
                <Money halalas={m.amount} className="font-semibold" /> <Ltr className="text-sm text-ink-3">{Math.round((m.amount / all) * 100)}%</Ltr>
              </span>
            </span>
            <Bar share={m.amount / all} />
          </li>
        ))}
      </ul>
    </Card>
  );
}

function Attendance({ r }: { r: Report }) {
  const { tx } = useLang();
  const booked = r.attended + r.noShow;
  const came = booked ? r.attended / booked : 0;
  return (
    <Card title={tx("الحضور", "Attendance")}>
      {booked === 0 ? (
        <p className="text-ink-2">{tx("لا توجد مواعيد في هذه الفترة.", "No bookings in this period.")}</p>
      ) : (
        <>
          <p className="text-[1.75rem] leading-tight font-bold"><Ltr>{Math.round(came * 100)}%</Ltr></p>
          <Bar share={came} />
          <p className="mt-3 text-ink-2">{tx(`حضر ${r.attended} من ${booked}، ولم يحضر ${r.noShow}.`, `${r.attended} came and ${r.noShow} did not.`)}</p>
        </>
      )}
    </Card>
  );
}

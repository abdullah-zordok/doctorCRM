import { useState } from "react";
import type { Report } from "../../shared/types.js";
import { formatRiyals } from "../../shared/money.js";
import { useReport } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { METHOD, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { Choice, cx, Loading, Money } from "../ui/kit.js";

export default function ReportsPage() {
  const { tx } = useLang();
  const f = useFormat();
  const [days, setDays] = useState<"7" | "30">("30");
  const report = useReport(days === "7" ? 7 : 30);
  const r = report.data;
  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold lg:text-3xl">{tx("التقارير", "Reports")}</h1>
          {r && (
            <p className="text-ink-2">
              {f.date(`${r.from}T09:00:00Z`)} {tx("إلى", "to")} {f.date(`${r.to}T09:00:00Z`)}
            </p>
          )}
        </div>
        <Choice hideLabel wrap label={tx("الفترة", "Period")} value={days} onChange={setDays} options={[{ value: "7", label: tx("آخر 7 أيام", "Last 7 days") }, { value: "30", label: tx("آخر 30 يومًا", "Last 30 days") }]} />
      </header>
      {report.isError && !r ? (
        <p className="rounded-carton bg-carton p-6 text-red">{problemText(report.error, tx)}</p>
      ) : !r ? (
        <div className="rounded-carton bg-carton">
          <Loading rows={8} />
        </div>
      ) : (
        <Body r={r} fading={report.isPlaceholderData} />
      )}
    </div>
  );
}

function Body({ r, fading }: { r: Report; fading: boolean }) {
  const { tx } = useLang();
  const f = useFormat();
  const booked = r.attended + r.noShow;
  const missed = booked ? Math.round((r.noShow / booked) * 100) : 0;
  const facts: [string, string, string?][] = [
    [tx("مرضى جدد", "New patients"), String(r.newPatients)],
    [tx("لم يحضروا", "Did not come"), String(r.noShow), booked ? tx(`${missed}% من المواعيد`, `${missed}% of bookings`) : undefined],
    [tx("الانتظار المعتاد", "Usual wait"), r.waitMinutes === null ? tx("لا يوجد بعد", "None yet") : f.minutes(r.waitMinutes)],
    [tx("المتبقي على كل المرضى", "Owed by all patients"), f.money(r.due)]
  ];
  return (
    <div className={cx("grid items-start gap-5 transition-opacity lg:grid-cols-2", fading && "opacity-60")}>
      <Columns title={tx("المحصّل", "Money taken")} total={f.money(r.collected)} days={r.days.map((d) => ({ day: d.day, value: d.collected / 100 }))} show={(v) => f.money(Math.round(v * 100))} />
      <Columns title={tx("الزيارات", "Visits")} total={String(r.visits)} days={r.days.map((d) => ({ day: d.day, value: d.visits }))} show={(v) => tx(`${v} زيارة`, `${v} visits`)} whole />
      <dl className="grid grid-cols-2 gap-x-6 gap-y-6 rounded-carton bg-carton p-5 sm:p-7">
        {facts.map(([label, value, note]) => (
          <div key={label}>
            <dt className="text-ink-2">{label}</dt>
            <dd className="text-2xl font-semibold">{value}</dd>
            {note && <dd className="text-sm text-ink-3">{note}</dd>}
          </div>
        ))}
      </dl>
      <Methods r={r} />
      <details className="overflow-hidden rounded-carton bg-carton lg:col-span-2">
        <summary className="flex min-h-13 items-center px-5 font-semibold hover:bg-ground/60">{tx("الأرقام يومًا بيوم", "The numbers day by day")}</summary>
        <div className="overflow-x-auto">
          <table className="w-full text-start">
            <thead className="bg-foil text-sm text-ink-2">
              <tr>
                {[tx("اليوم", "Day"), tx("الزيارات", "Visits"), tx("المحصّل", "Money taken")].map((h) => (
                  <th key={h} scope="col" className="px-5 py-2 text-start font-medium">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {[...r.days].reverse().map((d) => (
                <tr key={d.day} className="border-t border-line">
                  <th scope="row" className="px-5 py-2 text-start font-normal">
                    {f.dayLong(d.day)}
                  </th>
                  <td className="px-5 py-2">{d.visits}</td>
                  <td className="px-5 py-2">
                    <Money halalas={d.collected} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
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

function Columns({ title, total, days, show, whole }: { title: string; total: string; days: { day: string; value: number }[]; show: (v: number) => string; whole?: boolean }) {
  const { tx } = useLang();
  const f = useFormat();
  const [active, setActive] = useState<number | null>(null);
  const max = Math.max(...days.map((d) => d.value));
  const top = niceTop(max, whole);
  const picked = active === null ? null : days[active];
  const every = days.length > 7 ? 7 : 1;
  return (
    <figure className="rounded-carton bg-carton p-5 sm:p-7">
      <figcaption className="mb-6 flex min-h-18 items-start justify-between gap-x-4">
        <span>
          <span className="block text-ink-2">{title}</span>
          <span className="text-3xl font-semibold">{total}</span>
        </span>
        <span aria-live="polite" className="min-h-6 text-end text-ink-2">
          {picked && (
            <>
              <strong className="font-semibold text-ink">{show(picked.value)}</strong> {f.dayLong(picked.day)}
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
        <div className="relative h-44" onPointerLeave={() => setActive(null)}>
          {[0, 50, 100].map((y) => (
            <span key={y} aria-hidden className="absolute inset-x-0 h-px bg-line" style={{ top: `${y}%` }} />
          ))}
          <div className="absolute inset-0 flex" role="group" aria-label={tx(`${title} لكل يوم`, `${title} per day`)}>
            {days.map((d, i) => (
              <button
                key={d.day}
                type="button"
                aria-label={`${f.dayLong(d.day)}: ${show(d.value)}`}
                onPointerEnter={() => setActive(i)}
                onFocus={() => setActive(i)}
                onBlur={() => setActive(null)}
                className={cx("flex h-full min-w-0 flex-1 items-end justify-center px-px", active === i && "bg-ink/5")}
              >
                {d.value > 0 && <span className="w-full max-w-6 rounded-t-[4px] bg-[var(--color-chart)] transition-[height] duration-300" style={{ height: `${Math.max(1.5, (d.value / top) * 100)}%` }} />}
              </button>
            ))}
          </div>
        </div>
        <span />
        <div className="flex pt-2 text-xs text-ink-3" aria-hidden>
          {days.map((d, i) => (
            <span key={d.day} className="relative h-4 min-w-0 flex-1">
              {(days.length - 1 - i) % every === 0 && <span className={cx("absolute whitespace-nowrap", every > 1 && i === days.length - 1 ? "end-0" : "start-1/2 ltr:-translate-x-1/2 rtl:translate-x-1/2")}>{every === 1 ? f.dayShort(d.day) : f.dayMonth(d.day)}</span>}
            </span>
          ))}
        </div>
      </div>
    </figure>
  );
}

function Methods({ r }: { r: Report }) {
  const { tx } = useLang();
  const f = useFormat();
  const most = Math.max(1, ...r.methods.map((m) => m.amount));
  return (
    <section className="rounded-carton bg-carton p-5 sm:p-7">
      <h2 className="mb-4 text-ink-2">{tx("كيف دفع المرضى", "How patients paid")}</h2>
      {r.methods.length === 0 && <p>{tx("لا توجد دفعات في هذه الفترة.", "No payments in this period.")}</p>}
      <ul className="flex flex-col gap-3.5">
        {r.methods.map((m) => (
          <li key={m.method}>
            <span className="flex justify-between gap-3">
              <span>{f.pair(METHOD[m.method])}</span>
              <Money halalas={m.amount} className="font-semibold" />
            </span>
            <span aria-hidden className="mt-1.5 block h-2.5 rounded-e-[4px] bg-[var(--color-chart)]" style={{ width: `${Math.max(1, (m.amount / most) * 100)}%` }} />
          </li>
        ))}
      </ul>
    </section>
  );
}

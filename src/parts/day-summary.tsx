import type { Status } from "../../shared/flow.js";
import type { Appointment } from "../../shared/types.js";
import { STATUS, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { Card } from "../ui/kit.js";

const PARTS: { status: Status; color: string }[] = [
  { status: "done", color: "var(--color-done)" },
  { status: "checkout", color: "var(--color-desk)" },
  { status: "in_visit", color: "var(--color-brand)" },
  { status: "arrived", color: "var(--color-wait)" },
  { status: "booked", color: "#b7c2d4" },
  { status: "no_show", color: "var(--color-red)" }
];

/** Where today's patients are, as one ring and the same numbers in words. */
export function DaySummary({ appointments, className }: { appointments: Appointment[]; className?: string }) {
  const { tx } = useLang();
  const f = useFormat();
  const counts = PARTS.map((p) => ({ ...p, n: appointments.filter((a) => a.status === p.status).length })).filter((p) => p.n > 0);
  const total = counts.reduce((n, p) => n + p.n, 0);
  const round = 2 * Math.PI * 42;
  const gap = counts.length > 1 ? 3 : 0;
  const parts = counts.map((p, i) => ({ ...p, from: counts.slice(0, i).reduce((n, q) => n + q.n, 0) }));
  return (
    <Card title={tx("ملخص اليوم", "Today in numbers")} className={className}>
      <div className="flex items-center gap-6">
        <div className="relative size-32 shrink-0">
          <svg viewBox="0 0 100 100" className="size-full -rotate-90" aria-hidden>
            <circle cx="50" cy="50" r="42" fill="none" stroke="var(--color-mute)" strokeWidth="13" />
            {parts.map((p) => (
              <circle key={p.status} cx="50" cy="50" r="42" fill="none" stroke={p.color} strokeWidth="13" strokeDasharray={`${Math.max(0.5, (p.n / total) * round - gap)} ${round}`} strokeDashoffset={-(p.from / total) * round} />
            ))}
          </svg>
          <p className="absolute inset-0 grid place-content-center text-center leading-tight">
            <span className="text-2xl font-bold">{total}</span>
            <span className="text-xs text-ink-3">{tx("موعد", "bookings")}</span>
          </p>
        </div>
        <ul className="flex min-w-0 flex-1 flex-col gap-1.5">
          {counts.map((p) => (
            <li key={p.status} className="flex items-center gap-2.5">
              <span aria-hidden className="size-2.5 shrink-0 rounded-full" style={{ background: p.color }} />
              <span className="flex-1 truncate text-ink-2">{f.pair(STATUS[p.status])}</span>
              <span className="font-semibold tabular-nums">{p.n}</span>
            </li>
          ))}
        </ul>
      </div>
    </Card>
  );
}

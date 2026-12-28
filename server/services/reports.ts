import { sql } from "drizzle-orm";
import type { PayMethod } from "../../shared/flow.js";
import { addDays, at, CLINIC_TZ, dayOf } from "../../shared/time.js";
import type { Report } from "../../shared/types.js";
import type { Actor } from "../http.js";

export async function report(actor: Actor, days: number): Promise<Report> {
  const to = dayOf(new Date());
  const from = addDays(to, 1 - days);
  const start = at(from, 0);
  const end = at(addDays(to, 1), 0);
  const id = actor.clinic.id;
  const range = { start: start.toISOString(), end: end.toISOString() };

  const run = async <T>(query: ReturnType<typeof sql>) => {
    const result = (await actor.db.execute(query)) as unknown;
    return (Array.isArray(result) ? result : (result as { rows: unknown[] }).rows) as T[];
  };

  const [visitDays, moneyDays, methods, totals] = await Promise.all([
    run<{ day: string; n: number }>(sql`
      select to_char(started_at at time zone ${CLINIC_TZ}, 'YYYY-MM-DD') as day, count(*)::int as n
      from visits where clinic_id = ${id} and signed_at is not null and started_at >= ${range.start} and started_at < ${range.end}
      group by 1`),
    run<{ day: string; amount: number }>(sql`
      select to_char(created_at at time zone ${CLINIC_TZ}, 'YYYY-MM-DD') as day, sum(amount)::int as amount
      from payments where clinic_id = ${id} and voided_at is null and created_at >= ${range.start} and created_at < ${range.end}
      group by 1`),
    run<{ method: PayMethod; amount: number }>(sql`
      select method, sum(amount)::int as amount
      from payments where clinic_id = ${id} and voided_at is null and created_at >= ${range.start} and created_at < ${range.end}
      group by 1 order by 2 desc`),
    run<{ due: number; new_patients: number; no_show: number; attended: number; wait: number | null }>(sql`
      select
        (select coalesce(sum(i.total - coalesce((select sum(y.amount) from payments y where y.invoice_id = i.id and y.voided_at is null), 0)), 0)::int
          from invoices i where i.clinic_id = ${id}) as due,
        (select count(*)::int from patients where clinic_id = ${id} and created_at >= ${range.start} and created_at < ${range.end}) as new_patients,
        count(*) filter (where status = 'no_show')::int as no_show,
        count(*) filter (where status in ('arrived', 'in_visit', 'checkout', 'done'))::int as attended,
        (percentile_cont(0.5) within group (order by extract(epoch from started_at - arrived_at) / 60)
          filter (where started_at is not null and arrived_at is not null))::float as wait
      from appointments where clinic_id = ${id} and starts_at >= ${range.start} and starts_at < ${range.end}`)
  ]);

  const visitsBy = new Map(visitDays.map((d) => [d.day, d.n]));
  const moneyBy = new Map(moneyDays.map((d) => [d.day, d.amount]));
  const list = Array.from({ length: days }, (_, i) => {
    const day = addDays(from, i);
    return { day, visits: visitsBy.get(day) ?? 0, collected: moneyBy.get(day) ?? 0 };
  });
  const sums = totals[0];
  return {
    from,
    to,
    days: list,
    visits: list.reduce((n, d) => n + d.visits, 0),
    collected: list.reduce((n, d) => n + d.collected, 0),
    due: sums?.due ?? 0,
    newPatients: sums?.new_patients ?? 0,
    noShow: sums?.no_show ?? 0,
    attended: sums?.attended ?? 0,
    waitMinutes: sums?.wait === null || sums?.wait === undefined ? null : Math.round(sums.wait),
    methods
  };
}

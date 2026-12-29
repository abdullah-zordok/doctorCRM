import type { ReactNode } from "react";
import { displayPhone } from "../../shared/text.js";
import type { Appointment } from "../../shared/types.js";
import { minutesSince, TYPE, useFormat, useNow } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { AllergyTag, cx, FileNo, Ltr, PersonLine, StatusTag, table as t } from "../ui/kit.js";

/** The people of a day, one per row. The whole row opens the booking. */
export function VisitTable({ items, label, last, onOpen, action }: { items: Appointment[]; label: string; /** Time spent so far, or the phone number: its own column when there is room, a second line when not. */ last: "since" | "phone"; onOpen: (a: Appointment) => void; action?: (a: Appointment) => ReactNode }) {
  const { tx } = useLang();
  const f = useFormat();
  const now = useNow();
  const since = (a: Appointment) => {
    if (a.status === "arrived") return tx(`ينتظر منذ ${f.minutes(minutesSince(a.arrivedAt, now))}`, `Waiting ${f.minutes(minutesSince(a.arrivedAt, now))}`);
    if (a.status === "in_visit") return tx(`دخل منذ ${f.minutes(minutesSince(a.startedAt, now))}`, `Inside ${f.minutes(minutesSince(a.startedAt, now))}`);
    const late = minutesSince(a.startsAt, now);
    if (a.status === "booked" && late >= 10) return tx(`متأخر ${f.minutes(late)}`, `${f.minutes(late)} late`);
    if (a.status === "checkout" && a.followUpDays) return tx("يحتاج مراجعة", "Needs follow-up");
    return "";
  };
  return (
    <table className={t.table} aria-label={label}>
      <thead className={t.head}>
        <tr>
          <th scope="col" className={cx(t.th, "w-px")}>{tx("الوقت", "Time")}</th>
          <th scope="col" className={cx(t.th, "w-[34%]")}>{tx("المريض", "Patient")}</th>
          <th scope="col" className={cx(t.th, "@3xl:min-w-36")}>{tx("الزيارة", "Visit")}</th>
          <th scope="col" className={cx(t.th, "w-px @max-5xl:hidden")}>{last === "phone" ? tx("الجوال", "Mobile") : tx("المدة", "Duration")}</th>
          <th scope="col" className={cx(t.th, "w-px")}>{tx("الحالة", "Status")}</th>
          {action && (
            <th scope="col" className={cx(t.th, "w-px")}>
              <span className="sr-only">{tx("الإجراء", "Action")}</span>
            </th>
          )}
        </tr>
      </thead>
      <tbody className={t.body}>
        {items.map((a) => {
          const off = a.status === "cancelled" || a.status === "no_show";
          const passed = since(a);
          const fifth = last === "phone" ? <Ltr>{displayPhone(a.patient.phone)}</Ltr> : passed;
          return (
            <tr key={a.id} className={t.row}>
              <td className={cx(t.td, t.wide, "font-medium whitespace-nowrap", off && "text-ink-3")}>{f.time(a.startsAt)}</td>
              <td className={t.td}>
                <button type="button" onClick={() => onOpen(a)} className={cx(t.open, "flex w-full min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5")}>
                  <PersonLine patient={a.patient} off={off}>
                    <span className="@3xl:hidden">
                      {f.time(a.startsAt)}{f.sep}{passed || f.pair(TYPE[a.type])}
                    </span>
                    <span className="@max-3xl:hidden">
                      <FileNo no={a.patient.fileNo} />{f.sep}{f.gender(a.patient.gender)}{f.sep}{f.age(a.patient.birthDate)}
                    </span>
                  </PersonLine>
                  <span className="flex flex-wrap items-center gap-1.5 @max-3xl:ps-13">
                    <span className="@3xl:hidden">
                      <StatusTag status={a.status} />
                    </span>
                    <AllergyTag allergies={a.patient.allergies} />
                  </span>
                </button>
              </td>
              <td className={cx(t.td, t.wide)}>
                {f.pair(TYPE[a.type])}
                {a.note && <span className="block text-sm text-ink-3">{a.note}</span>}
              </td>
              <td className={cx(t.td, "whitespace-nowrap text-ink-2 @max-5xl:hidden")}>{fifth}</td>
              <td className={cx(t.td, t.wide, "whitespace-nowrap")}>
                <StatusTag status={a.status} />
                {fifth && <span className="mt-1 block text-sm text-ink-2 @5xl:hidden">{fifth}</span>}
              </td>
              {action && <td className={cx(t.td, "text-end @3xl:whitespace-nowrap")}>{action(a)}</td>}
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

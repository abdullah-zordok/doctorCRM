import { CalendarClock, FolderOpen, Undo2, UserX, X } from "lucide-react";
import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import type { Status } from "../../shared/flow.js";
import { addDays, dayOf } from "../../shared/time.js";
import type { Appointment, PatientBrief } from "../../shared/types.js";
import { send, useChange } from "../lib/api.js";
import { arCount, minutesSince, TYPE, useFormat, useNow } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { AllergyTag, Button, buttonClass, Dialog, PersonLine, StatusTag } from "../ui/kit.js";
import { useToast } from "../ui/toast.js";
import { type BookingStart, MoveDialog } from "./booking.js";

export function useMove() {
  const { fail } = useToast();
  const move = useChange(({ id, to }: { id: string; to: Status }) => send("POST", `/appointments/${id}/move`, { to }));
  return { busyId: move.isPending ? move.variables.id : null, move: (id: string, to: Status, onDone?: () => void) => move.mutate({ id, to }, { onError: fail, onSuccess: onDone }) };
}

export function useStartVisit() {
  const { fail } = useToast();
  const go = useNavigate();
  const start = useChange(
    (input: { appointmentId?: string; patientId?: string }) => send<{ id: string }>("POST", "/visits", input),
    (out) => void go(`/visits/${out.id}`)
  );
  return { busyId: start.isPending ? (start.variables.appointmentId ?? start.variables.patientId) : null, start: (input: { appointmentId?: string; patientId?: string }) => start.mutate(input, { onError: fail }) };
}

/** Everything about one booking, and what can be done with it now. */
export function AppointmentDialog({ appointment: a, onClose, onPay, onBook }: { appointment: Appointment; onClose: () => void; onPay: (invoiceId: string) => void; onBook: (start: BookingStart) => void }) {
  const { tx } = useLang();
  const f = useFormat();
  const now = useNow();
  const { isDoctor } = useSession();
  const { move, busyId } = useMove();
  const { start, busyId: starting } = useStartVisit();
  const [moving, setMoving] = useState(false);
  const [sure, setSure] = useState(false);
  const today = dayOf(a.startsAt) === dayOf(new Date());
  const busy = busyId === a.id;

  if (moving) return <MoveDialog appointment={a} onClose={onClose} />;

  const to = (status: Status) => move(a.id, status, onClose);
  const facts: [string, string][] = [
    [tx("الموعد", "Time"), `${f.dayLong(dayOf(a.startsAt))}${f.sep}${f.time(a.startsAt)}${a.walkIn ? tx("، بدون حجز", ", walk-in") : ""}`],
    [tx("نوع الزيارة", "Visit type"), f.pair(TYPE[a.type])]
  ];
  if (a.note) facts.push([tx("السبب", "Reason"), a.note]);
  if (a.arrivedAt) facts.push([tx("وصل", "Arrived"), f.time(a.arrivedAt)]);
  if (a.status === "arrived") facts.push([tx("ينتظر منذ", "Waiting for"), f.minutes(minutesSince(a.arrivedAt, now))]);
  if (a.followUpDays) facts.push([tx("المراجعة", "Follow-up"), tx(`بعد ${arCount(a.followUpDays, "يوم", "يومين", "أيام", "يومًا")}`, `in ${a.followUpDays} days`)]);

  return (
    <Dialog title={tx("تفاصيل الموعد", "Booking details")} onClose={onClose}>
      <div className="flex flex-col gap-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <PersonLine patient={a.patient} big />
          <StatusTag status={a.status} />
        </div>
        {a.patient.allergies.length > 0 && (
          <div>
            <AllergyTag allergies={a.patient.allergies} full />
          </div>
        )}
        <dl className="grid grid-cols-[auto_1fr] gap-x-8 gap-y-2.5 rounded-card border border-line px-4 py-3.5">
          {facts.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-ink-3">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>

        <div className="flex flex-wrap gap-2.5">
          {isDoctor && today && (a.status === "arrived" || a.status === "booked") && (
            <Button look="main" busy={starting === a.id} onClick={() => start({ appointmentId: a.id })}>
              {tx("ابدأ الزيارة", "Start the visit")}
            </Button>
          )}
          {isDoctor && a.visitId && (
            <Link to={`/visits/${a.visitId}`} className={buttonClass({ look: "main" })}>
              {a.status === "in_visit" ? tx("أكمل الزيارة", "Continue the visit") : tx("افتح الزيارة", "Open the visit")}
            </Link>
          )}
          {today && (a.status === "booked" || a.status === "no_show") && (
            <Button look={isDoctor ? "line" : "main"} busy={busy} onClick={() => to("arrived")}>
              {tx("وصل", "Arrived")}
            </Button>
          )}
          {a.invoiceId && (
            <Button look={a.due > 0 && !isDoctor ? "main" : "line"} onClick={() => onPay(a.invoiceId ?? "")}>
              {a.due > 0 ? tx(`تحصيل ${f.money(a.due)}`, `Take ${f.money(a.due)}`) : tx("الفاتورة", "Bill")}
            </Button>
          )}
          {a.followUpDays && <FollowUpButton patient={a.patient} days={a.followUpDays} from={dayOf(a.startsAt)} onBook={onBook} />}
          <Link to={`/patients/${a.patient.id}`} className={buttonClass()}>
            <FolderOpen className="size-4.5" aria-hidden />
            {tx("ملف المريض", "Patient file")}
          </Link>
          {a.status === "booked" && (
            <Button onClick={() => setMoving(true)}>
              <CalendarClock className="size-4.5" aria-hidden />
              {tx("نقل الموعد", "Move")}
            </Button>
          )}
          {a.status === "checkout" && (
            <Button busy={busy} onClick={() => to("done")}>
              {tx("غادر، ويدفع لاحقًا", "Left, will pay later")}
            </Button>
          )}
        </div>

        {(a.status === "booked" || a.status === "arrived") && (
          <div className="flex flex-wrap items-center gap-2 border-t border-line pt-4">
            {sure ? (
              <>
                <p className="me-auto font-medium">{tx("إلغاء هذا الموعد؟", "Cancel this booking?")}</p>
                <Button size="sm" look="danger" busy={busy} onClick={() => to("cancelled")}>
                  {tx("نعم، ألغه", "Yes, cancel it")}
                </Button>
                <Button size="sm" look="quiet" onClick={() => setSure(false)}>
                  {tx("لا", "No")}
                </Button>
              </>
            ) : (
              <>
                {a.status === "arrived" && (
                  <Button size="sm" look="quiet" busy={busy} onClick={() => to("booked")}>
                    <Undo2 className="flip-rtl size-4" aria-hidden />
                    {tx("لم يصل، تراجع", "Not here, undo")}
                  </Button>
                )}
                {today && (
                  <Button size="sm" look="quiet" busy={busy} onClick={() => to("no_show")}>
                    <UserX className="size-4" aria-hidden />
                    {tx("لم يحضر", "Did not come")}
                  </Button>
                )}
                <Button size="sm" look="quiet" className="hover:text-red-ink" onClick={() => setSure(true)}>
                  <X className="size-4" aria-hidden />
                  {tx("إلغاء الموعد", "Cancel booking")}
                </Button>
              </>
            )}
          </div>
        )}
      </div>
    </Dialog>
  );
}

export function FollowUpButton({ patient, days, from, onBook, look }: { patient: PatientBrief; days: number; from: string; onBook: (start: BookingStart) => void; look?: "main" | "line" }) {
  const { tx } = useLang();
  const target = addDays(from, days);
  const today = dayOf(new Date());
  return (
    <Button look={look} onClick={() => onBook({ patient, type: "follow_up", day: target > today ? target : today })}>
      <CalendarClock className="size-4.5" aria-hidden />
      {tx("حجز المراجعة", "Book follow-up")}
    </Button>
  );
}

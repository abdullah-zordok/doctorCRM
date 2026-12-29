import { UserRoundPen } from "lucide-react";
import { useState } from "react";
import type { VisitType } from "../../shared/flow.js";
import { VISIT_TYPES } from "../../shared/flow.js";
import { dayOf } from "../../shared/time.js";
import type { Appointment, PatientBrief } from "../../shared/types.js";
import { send, useChange } from "../lib/api.js";
import { TYPE, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { AllergyTag, Button, Choice, Dialog, Field, PersonLine } from "../ui/kit.js";
import { useToast } from "../ui/toast.js";
import { PatientDialog } from "./patient-form.js";
import { PatientPicker, SlotPicker } from "./pickers.js";

/** Books a time, or puts a patient without a booking straight in the waiting line. */
export type BookingStart = { walkIn?: boolean; patient?: PatientBrief; startsAt?: string; day?: string; type?: VisitType };

export function BookingDialog({ walkIn, patient: given, startsAt: givenTime, day, type: givenType, onClose }: BookingStart & { onClose: () => void }) {
  const { tx, name } = useLang();
  const f = useFormat();
  const { say, fail } = useToast();
  const { isDoctor } = useSession();
  const [patient, setPatient] = useState<PatientBrief | null>(given ?? null);
  const [registering, setRegistering] = useState<string | null>(null);
  const [startsAt, setStartsAt] = useState<string | null>(givenTime ?? null);
  const [type, setType] = useState<VisitType>(givenType ?? "new");
  const [note, setNote] = useState("");

  const save = useChange(
    () => (walkIn ? send("POST", "/walk-ins", { patientId: patient?.id, type, note }) : send("POST", "/appointments", { patientId: patient?.id, startsAt, type, note })),
    () => {
      say(walkIn ? tx("أُضيف إلى الانتظار", "Added to the waiting line") : tx(`حُجز ${f.time(startsAt ?? "")}`, `Booked ${f.time(startsAt ?? "")}`));
      onClose();
    }
  );

  if (registering !== null) {
    return <PatientDialog typed={registering} canSeeMedical={isDoctor} onClose={() => setRegistering(null)} onSaved={setPatient} />;
  }

  return (
    <Dialog
      title={walkIn ? tx("مريض حضر بدون موعد", "Patient here without a booking") : tx("موعد جديد", "New booking")}
      onClose={onClose}
      footer={
        patient && (
          <>
            {!walkIn && startsAt && (
              <span className="me-auto font-medium">
                {f.dayLong(dayOf(startsAt))}{f.sep}{f.time(startsAt)}
              </span>
            )}
            <Button look="main" busy={save.isPending} disabled={!walkIn && !startsAt} onClick={() => save.mutate(undefined, { onError: fail })}>
              {walkIn ? tx("إضافة إلى الانتظار", "Add to waiting") : tx("تأكيد الموعد", "Confirm booking")}
            </Button>
          </>
        )
      }
    >
      {!patient ? (
        <PatientPicker onPick={setPatient} onNew={setRegistering} />
      ) : (
        <div className="flex flex-col gap-5">
          <div className="flex items-center justify-between gap-3 rounded-card border border-line bg-ground px-4 py-3">
            <div className="flex min-w-0 flex-col items-start gap-2">
              <PersonLine patient={patient} />
              <AllergyTag allergies={patient.allergies} />
            </div>
            {!given && (
              <Button size="sm" look="quiet" onClick={() => setPatient(null)} aria-label={tx(`تغيير المريض ${name(patient)}`, `Change patient ${name(patient)}`)}>
                <UserRoundPen className="size-4" aria-hidden />
                {tx("تغيير", "Change")}
              </Button>
            )}
          </div>
          <Choice label={tx("نوع الزيارة", "Visit type")} value={type} onChange={setType} options={VISIT_TYPES.map((t) => ({ value: t, label: f.pair(TYPE[t]) }))} />
          {!walkIn && <SlotPicker value={startsAt} day={day} onChange={setStartsAt} />}
          <Field label={tx("سبب الزيارة (اختياري)", "Reason (optional)")}>{(p) => <input {...p} className="field" value={note} maxLength={300} onChange={(e) => setNote(e.target.value)} placeholder={tx("مثال: متابعة الضغط", "For example: blood pressure follow-up")} />}</Field>
        </div>
      )}
    </Dialog>
  );
}

export function MoveDialog({ appointment, onClose }: { appointment: Appointment; onClose: () => void }) {
  const { tx, name } = useLang();
  const f = useFormat();
  const { say, fail } = useToast();
  const [startsAt, setStartsAt] = useState<string | null>(null);
  const save = useChange(
    () => send("PATCH", `/appointments/${appointment.id}`, { startsAt }),
    () => {
      say(tx("نُقل الموعد", "Booking moved"));
      onClose();
    }
  );
  return (
    <Dialog
      title={tx("نقل الموعد", "Move the booking")}
      onClose={onClose}
      footer={
        <Button look="main" busy={save.isPending} disabled={!startsAt} onClick={() => save.mutate(undefined, { onError: fail })}>
          {startsAt ? tx(`نقل إلى ${f.time(startsAt)}`, `Move to ${f.time(startsAt)}`) : tx("اختر وقتًا", "Pick a time")}
        </Button>
      }
    >
      <p className="mb-4 text-ink-2">
        <strong className="font-semibold text-ink">{name(appointment.patient)}</strong>{f.sep}{tx("الموعد الحالي", "now")} {f.dayLong(dayOf(appointment.startsAt))} {f.time(appointment.startsAt)}
      </p>
      <SlotPicker value={startsAt} onChange={setStartsAt} />
    </Dialog>
  );
}

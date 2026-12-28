import { CalendarPlus, Pencil, Phone, Plus, Stethoscope, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { dayOf } from "../../shared/time.js";
import { displayPhone } from "../../shared/text.js";
import type { PatientFile, Visit } from "../../shared/types.js";
import { send, useChange, usePatient } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { TYPE, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { AppointmentDialog, useStartVisit } from "../parts/appointment.js";
import { BookingDialog, type BookingStart } from "../parts/booking.js";
import { InvoiceDialog } from "../parts/invoice.js";
import { AllergyFields, PatientDialog } from "../parts/patient-form.js";
import { RxLine } from "../parts/rx-line.js";
import { AllergyTag, Button, Dialog, Empty, FileBlock, Loading, Ltr, Money, StatusTag } from "../ui/kit.js";
import { useToast } from "../ui/toast.js";

type Open = { view: string } | { pay: string } | { book: BookingStart } | "edit" | "allergy" | null;

export function PatientPage() {
  const { id = "" } = useParams();
  const { tx } = useLang();
  const file = usePatient(id);
  if (file.isError && !file.data) return <p className="rounded-carton bg-carton p-6 text-red">{problemText(file.error, tx)}</p>;
  if (!file.data) {
    return (
      <div className="rounded-carton bg-carton">
        <Loading rows={8} />
      </div>
    );
  }
  return <File data={file.data} />;
}

function File({ data }: { data: PatientFile }) {
  const { tx, lang, name } = useLang();
  const f = useFormat();
  const { isDoctor } = useSession();
  const { start, busyId } = useStartVisit();
  const [open, setOpen] = useState<Open>(null);
  const p = data.patient;
  const viewed = open && typeof open === "object" && "view" in open ? data.appointments.find((a) => a.id === open.view) : undefined;
  const now = new Date().toISOString();
  const next = data.appointments.filter((a) => a.status === "booked" && a.startsAt > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const inside = data.visits.find((v) => !v.signedAt);
  const signed = data.visits.filter((v) => v.signedAt);
  const due = data.invoices.reduce((n, i) => n + i.due, 0);

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-col gap-5 rounded-carton bg-carton p-5 sm:p-7">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex flex-col items-start gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <h1 className="text-3xl leading-tight font-semibold sm:text-4xl">{name(p)}</h1>
              <FileBlock no={p.fileNo} className="!px-2.5 !py-1 !text-lg" />
            </div>
            <p className="flex flex-wrap items-center gap-x-4 gap-y-1 text-ink-2">
              <span>
                {f.gender(p.gender)}{f.sep}{f.age(p.birthDate)}
              </span>
              <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1.5 text-green underline decoration-line-2 underline-offset-4 hover:decoration-green">
                <Phone className="size-4" aria-hidden />
                <Ltr>{displayPhone(p.phone)}</Ltr>
              </a>
              <span>{p.isCitizen ? tx(p.gender === "f" ? "سعودية" : "سعودي", "Saudi") : tx(p.gender === "f" ? "غير سعودية" : "غير سعودي", "Not Saudi")}</span>
            </p>
            {p.allergies.length > 0 && <AllergyTag allergies={p.allergies} full />}
          </div>
          <div className="flex flex-wrap gap-2">
            {isDoctor &&
              (inside ? (
                <Link to={`/visits/${inside.id}`} className="inline-flex min-h-11 items-center gap-2 rounded-full bg-green px-5 font-medium text-white hover:bg-green-deep">
                  <Stethoscope className="size-4.5" aria-hidden />
                  {tx("أكمل الزيارة", "Continue the visit")}
                </Link>
              ) : (
                <Button look="main" busy={busyId === p.id} onClick={() => start({ patientId: p.id })}>
                  <Stethoscope className="size-4.5" aria-hidden />
                  {tx("ابدأ زيارة", "Start a visit")}
                </Button>
              ))}
            <Button look={isDoctor ? "line" : "main"} onClick={() => setOpen({ book: { patient: p, type: signed.length || data.appointments.some((a) => a.status === "done") ? "follow_up" : "new" } })}>
              <CalendarPlus className="size-4.5" aria-hidden />
              {tx("حجز موعد", "Book")}
            </Button>
            <Button onClick={() => setOpen("edit")}>
              <Pencil className="size-4" aria-hidden />
              {tx("تعديل", "Edit")}
            </Button>
          </div>
        </div>
        {(p.note || (isDoctor && p.conditions.length > 0) || data.family.length > 0) && (
          <dl className="grid gap-x-10 gap-y-3 border-t border-line pt-4 sm:grid-cols-2 lg:grid-cols-3">
            {isDoctor && p.conditions.length > 0 && <Fact label={tx("أمراض مزمنة", "Long-term conditions")}>{p.conditions.join(f.sep)}</Fact>}
            {p.note && <Fact label={tx("ملاحظة", "Note")}>{p.note}</Fact>}
            {data.family.length > 0 && (
              <Fact label={tx("على نفس الجوال", "Same mobile")}>
                {data.family.map((m, i) => (
                  <span key={m.id}>
                    {i > 0 && f.sep}
                    <Link to={`/patients/${m.id}`} className="text-green underline decoration-line-2 underline-offset-4 hover:decoration-green">
                      {lang === "ar" ? m.nameAr : m.nameEn || m.nameAr}
                    </Link>
                  </span>
                ))}
              </Fact>
            )}
          </dl>
        )}
      </header>

      <div className="grid items-start gap-5 lg:grid-cols-[minmax(0,1.6fr)_minmax(19rem,1fr)]">
        <section>
          <h2 className="mb-3 text-xl font-semibold">{isDoctor ? tx("الزيارات", "Visits") : tx("المواعيد", "Bookings")}</h2>
          {isDoctor ? (
            signed.length === 0 ? (
              <div className="rounded-carton bg-carton">
                <Empty title={tx("لا توجد زيارات سابقة.", "No earlier visits.")} />
              </div>
            ) : (
              <ol className="flex flex-col gap-3">
                {signed.map((v, i) => (
                  <VisitCard key={v.id} visit={v} open={i === 0} />
                ))}
              </ol>
            )
          ) : (
            <Bookings data={data} onOpen={(view) => setOpen({ view })} />
          )}
        </section>

        <div className="flex flex-col gap-5">
          {next.length > 0 && (
            <SideBlock title={tx("الموعد القادم", "Next booking")}>
              {next.map((a) => (
                <button key={a.id} type="button" onClick={() => setOpen({ view: a.id })} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start hover:bg-ground/60">
                  <span className="font-medium">
                    {f.dayLong(dayOf(a.startsAt))}{f.sep}{f.time(a.startsAt)}
                  </span>
                  <span className="text-sm text-ink-3">{f.pair(TYPE[a.type])}</span>
                </button>
              ))}
            </SideBlock>
          )}
          <SideBlock title={tx("الحساسية", "Allergies")} action={<SmallAdd label={tx("إضافة", "Add")} onClick={() => setOpen("allergy")} />}>
            {p.allergies.length === 0 ? <p className="px-4 py-3 text-ink-2">{tx("لا توجد حساسية مسجلة.", "No allergies recorded.")}</p> : p.allergies.map((a) => <AllergyRow key={a.id} patientId={p.id} allergy={a} canRemove={isDoctor} />)}
          </SideBlock>
          <SideBlock title={tx("الفواتير", "Bills")} action={due > 0 ? <span className="font-semibold text-red">{tx("متبقي", "Owes")} <Money halalas={due} /></span> : undefined}>
            {data.invoices.length === 0 && <p className="px-4 py-3 text-ink-2">{tx("لا توجد فواتير.", "No bills.")}</p>}
            {data.invoices.slice(0, 8).map((i) => (
              <button key={i.id} type="button" onClick={() => setOpen({ pay: i.id })} className="flex w-full items-center justify-between gap-3 border-b border-line px-4 py-3 text-start last:border-b-0 hover:bg-ground/60">
                <span>
                  {f.date(i.createdAt)}
                  <span className="text-sm text-ink-3"> {tx("رقم", "no.")} {i.invoiceNo}</span>
                </span>
                {i.due > 0 ? <span className="font-medium text-red">{tx("متبقي", "Owes")} <Money halalas={i.due} /></span> : <Money halalas={i.total} className="text-ink-2" />}
              </button>
            ))}
          </SideBlock>
          {isDoctor && data.appointments.length > 0 && (
            <details className="overflow-hidden rounded-carton bg-carton">
              <summary className="flex min-h-12 items-center px-4 font-semibold hover:bg-ground/60">{tx("كل المواعيد", "All bookings")}</summary>
              <Bookings data={data} onOpen={(view) => setOpen({ view })} />
            </details>
          )}
        </div>
      </div>

      {open === "edit" && <PatientDialog file={p} canSeeMedical={isDoctor} onClose={() => setOpen(null)} />}
      {open === "allergy" && <AllergyDialog patientId={p.id} onClose={() => setOpen(null)} />}
      {viewed && <AppointmentDialog appointment={{ ...viewed, patient: p }} onClose={() => setOpen(null)} onPay={(pay) => setOpen({ pay })} onBook={(book) => setOpen({ book })} />}
      {open && typeof open === "object" && "pay" in open && <InvoiceDialog id={open.pay} onClose={() => setOpen(null)} />}
      {open && typeof open === "object" && "book" in open && <BookingDialog {...open.book} onClose={() => setOpen(null)} />}
    </div>
  );
}

const Fact = ({ label, children }: { label: string; children: React.ReactNode }) => (
  <div>
    <dt className="text-sm text-ink-3">{label}</dt>
    <dd>{children}</dd>
  </div>
);

function SideBlock({ title, action, children }: { title: string; action?: React.ReactNode; children: React.ReactNode }) {
  return (
    <section className="overflow-hidden rounded-carton bg-carton">
      <div className="flex min-h-12 items-center justify-between gap-3 bg-foil px-4">
        <h2 className="font-semibold">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

const SmallAdd = ({ label, onClick }: { label: string; onClick: () => void }) => (
  <button type="button" onClick={onClick} className="-me-2 inline-flex min-h-9 items-center gap-1 rounded-full px-3 text-sm font-medium text-green hover:bg-ink/6">
    <Plus className="size-4" aria-hidden />
    {label}
  </button>
);

function Bookings({ data, onOpen }: { data: PatientFile; onOpen: (id: string) => void }) {
  const { tx } = useLang();
  const f = useFormat();
  if (data.appointments.length === 0) return <div className="rounded-carton bg-carton"><Empty title={tx("لا توجد مواعيد.", "No bookings.")} /></div>;
  return (
    <ul className="overflow-hidden rounded-carton bg-carton">
      {data.appointments.map((a) => (
        <li key={a.id} className="border-b border-line last:border-b-0">
          <button type="button" onClick={() => onOpen(a.id)} className="flex w-full items-center justify-between gap-3 px-4 py-3 text-start hover:bg-ground/60">
            <span>
              <span className="font-medium">
                {f.date(a.startsAt)}{f.sep}{f.time(a.startsAt)}
              </span>
              <span className="block text-sm text-ink-3">{f.pair(TYPE[a.type])}</span>
            </span>
            <StatusTag status={a.status} />
          </button>
        </li>
      ))}
    </ul>
  );
}

function AllergyRow({ patientId, allergy, canRemove }: { patientId: string; allergy: PatientFile["patient"]["allergies"][number]; canRemove: boolean }) {
  const { tx } = useLang();
  const f = useFormat();
  const { fail, say } = useToast();
  const [sure, setSure] = useState(false);
  const remove = useChange(
    () => send("DELETE", `/patients/${patientId}/allergies/${allergy.id}`),
    () => say(tx("حُذفت الحساسية", "Allergy removed"))
  );
  return (
    <div className="flex min-h-12 items-center justify-between gap-3 border-b border-line px-4 py-2 last:border-b-0">
      <span>
        <span className="font-medium text-red">{f.allergy(allergy)}</span>
        {allergy.reaction && <span className="text-ink-2">: {allergy.reaction}</span>}
      </span>
      {canRemove &&
        (sure ? (
          <span className="flex gap-1">
            <Button size="sm" look="danger" busy={remove.isPending} onClick={() => remove.mutate(undefined, { onError: fail })}>
              {tx("حذف", "Remove")}
            </Button>
            <Button size="sm" look="quiet" onClick={() => setSure(false)}>
              {tx("لا", "No")}
            </Button>
          </span>
        ) : (
          <button type="button" className="grid size-9 place-items-center rounded-full text-ink-3 hover:bg-ink/6 hover:text-red" aria-label={tx(`حذف حساسية ${allergy.substance}`, `Remove ${allergy.substance} allergy`)} onClick={() => setSure(true)}>
            <X className="size-4.5" aria-hidden />
          </button>
        ))}
    </div>
  );
}

function AllergyDialog({ patientId, onClose }: { patientId: string; onClose: () => void }) {
  const { tx } = useLang();
  const { fail, say } = useToast();
  const [value, setValue] = useState({ substance: "", cls: null as string | null, reaction: "" });
  const save = useChange(
    () => send("POST", `/patients/${patientId}/allergies`, { ...value, substance: value.substance.trim() }),
    () => {
      say(tx("سُجّلت الحساسية", "Allergy recorded"));
      onClose();
    }
  );
  return (
    <Dialog
      title={tx("إضافة حساسية", "Add an allergy")}
      onClose={onClose}
      footer={
        <Button look="main" type="submit" form="allergy" busy={save.isPending} disabled={!value.substance.trim()}>
          {tx("حفظ", "Save")}
        </Button>
      }
    >
      <form
        id="allergy"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          save.mutate(undefined, { onError: fail });
        }}
      >
        <AllergyFields value={value} onChange={setValue} />
      </form>
    </Dialog>
  );
}

export function VisitCard({ visit: v, open }: { visit: Visit; open?: boolean }) {
  const { tx } = useLang();
  const f = useFormat();
  const rx = v.prescriptions.filter((r) => r.issuedAt && !r.voidedAt);
  const vitals = [
    v.bpSys && v.bpDia ? `${tx("الضغط", "BP")} ${v.bpSys}/${v.bpDia}` : null,
    v.pulse ? `${tx("النبض", "Pulse")} ${v.pulse}` : null,
    v.temp ? `${tx("الحرارة", "Temp")} ${v.temp}` : null,
    v.spo2 ? `${tx("الأكسجين", "SpO2")} ${v.spo2}%` : null,
    v.weight ? `${tx("الوزن", "Weight")} ${v.weight}` : null
  ].filter(Boolean);
  return (
    <li>
      <details open={open} className="overflow-hidden rounded-carton bg-carton">
        <summary className="flex min-h-14 flex-wrap items-center justify-between gap-x-4 px-4 py-2.5 hover:bg-ground/60 sm:px-5">
          <span className="text-lg font-semibold">{v.diagnosis}</span>
          <span className="text-sm text-ink-3">
            {f.date(v.startedAt)}{f.sep}{f.pair(TYPE[v.type])}
          </span>
        </summary>
        <div className="flex flex-col gap-3 border-t border-line px-4 py-4 sm:px-5">
          <dl className="flex flex-col gap-3">
          {v.complaint && <Fact label={tx("الشكوى", "Complaint")}>{v.complaint}</Fact>}
          {(v.findings || vitals.length > 0) && (
            <Fact label={tx("الفحص", "Findings")}>
              {vitals.length > 0 && <span className="block">{vitals.join(f.sep)}</span>}
              <span className="whitespace-pre-line">{v.findings}</span>
            </Fact>
          )}
          {v.plan && <Fact label={tx("الخطة", "Plan")}><span className="whitespace-pre-line">{v.plan}</span></Fact>}
          {rx.map((r) => (
            <Fact key={r.id} label={tx(`وصفة ${r.rxNo}`, `Prescription ${r.rxNo}`)}>
              <ul>
                {r.items.map((i, n) => (
                  <li key={n}>
                    <RxLine item={i} />
                  </li>
                ))}
              </ul>
            </Fact>
          ))}
          </dl>
          <div>
            <Link to={`/visits/${v.id}`} className="font-medium text-green underline decoration-line-2 underline-offset-4 hover:decoration-green">
              {tx("فتح الزيارة", "Open the visit")}
            </Link>
          </div>
        </div>
      </details>
    </li>
  );
}

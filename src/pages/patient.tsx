import { ArrowRight, CalendarDays, CalendarPlus, ChevronDown, ClipboardList, FileText, House, Pencil, Phone, Plus, ReceiptText, Stethoscope, X } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { dayOf } from "../../shared/time.js";
import { displayPhone } from "../../shared/text.js";
import type { PatientFile, Prescription, Visit } from "../../shared/types.js";
import { send, useChange, usePatient } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { arCount, TYPE, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { AppointmentDialog, useStartVisit } from "../parts/appointment.js";
import { BookingDialog, type BookingStart } from "../parts/booking.js";
import { InvoiceDialog, PaidTag } from "../parts/invoice.js";
import { AllergyFields, PatientDialog } from "../parts/patient-form.js";
import { RxLine } from "../parts/rx-line.js";
import { Avatar, Button, buttonClass, Card, cx, Dialog, Empty, FileNo, IconDisc, Loading, Ltr, Money, pill, StatusTag, Tabs } from "../ui/kit.js";
import { useToast } from "../ui/toast.js";

type Open = { view: string } | { pay: string } | { book: BookingStart } | "edit" | "allergy" | null;
type Tab = "all" | "visits" | "rx" | "bookings" | "bills";

export function PatientPage() {
  const { id = "" } = useParams();
  const { tx } = useLang();
  const file = usePatient(id);
  if (file.isError && !file.data) {
    return (
      <Card>
        <p className="text-red-ink">{problemText(file.error, tx)}</p>
      </Card>
    );
  }
  if (!file.data) {
    return (
      <Card flush>
        <Loading rows={9} />
      </Card>
    );
  }
  return <File key={id} data={file.data} />;
}

function File({ data }: { data: PatientFile }) {
  const { tx, name } = useLang();
  const f = useFormat();
  const { isDoctor } = useSession();
  const { start, busyId } = useStartVisit();
  const [open, setOpen] = useState<Open>(null);
  const [tab, setTab] = useState<Tab>("all");
  const [now] = useState(() => new Date().toISOString());
  const p = data.patient;
  const viewed = open && typeof open === "object" && "view" in open ? data.appointments.find((a) => a.id === open.view) : undefined;
  const next = data.appointments.filter((a) => a.status === "booked" && a.startsAt > now).sort((a, b) => a.startsAt.localeCompare(b.startsAt));
  const inside = data.visits.find((v) => !v.signedAt);
  const signed = data.visits.filter((v) => v.signedAt);
  const rx = signed.flatMap((v) => v.prescriptions.filter((r) => r.issuedAt).map((r) => ({ ...r, diagnosis: v.diagnosis, visitId: v.id })));
  const due = data.invoices.reduce((n, i) => n + i.due, 0);
  const cameLast = signed[0]?.startedAt ?? data.appointments.filter((a) => a.status === "done").sort((a, b) => b.startsAt.localeCompare(a.startsAt))[0]?.startsAt;
  const view = (id: string) => setOpen({ view: id });

  return (
    <div className="flex flex-col gap-5">
      <Link to="/patients" className="-my-1 inline-flex items-center gap-2 self-start font-medium text-ink-2 hover:text-ink">
        <ArrowRight className="size-4.5 ltr:-scale-x-100" aria-hidden />
        {tx("كل المرضى", "All patients")}
      </Link>

      <Card flush>
        <div className="flex flex-wrap items-center justify-between gap-x-8 gap-y-5 p-5 sm:p-6">
          <div className="flex min-w-0 items-center gap-4">
            <Avatar id={p.id} name={name(p)} className="size-18 text-xl" />
            <div className="min-w-0">
              <h1 className="text-2xl leading-snug font-bold">{name(p)}</h1>
              <p className="flex flex-wrap items-center gap-x-3 gap-y-1 text-ink-2">
                <span>
                  {f.gender(p.gender)}{f.sep}{f.age(p.birthDate)}{f.sep}{p.isCitizen ? tx(p.gender === "f" ? "سعودية" : "سعودي", "Saudi") : tx(p.gender === "f" ? "غير سعودية" : "غير سعودي", "Not Saudi")}
                </span>
                <FileNo no={p.fileNo} className={cx(pill, "bg-brand-soft text-brand-ink")} />
              </p>
            </div>
          </div>
          <dl className="grid flex-1 grid-cols-2 gap-x-6 gap-y-4 border-line max-2xl:order-3 max-2xl:basis-full max-2xl:border-t max-2xl:pt-5 sm:grid-cols-4 2xl:max-w-3xl">
            <Fact label={tx("الجوال", "Mobile")}>
              <a href={`tel:${p.phone}`} className="inline-flex items-center gap-1.5 text-brand-ink hover:underline">
                <Phone className="size-4" aria-hidden />
                <Ltr>{displayPhone(p.phone)}</Ltr>
              </a>
            </Fact>
            <Fact label={tx("آخر زيارة", "Last visit")}>{cameLast ? f.date(cameLast) : tx("لم يزر بعد", "None yet")}</Fact>
            <Fact label={tx("الموعد القادم", "Next booking")}>{next[0] ? `${f.dayMonth(dayOf(next[0].startsAt))}${f.sep}${f.time(next[0].startsAt)}` : tx("لا يوجد", "None")}</Fact>
            <Fact label={tx("المتبقي عليه", "Owes")}>{due > 0 ? <Money halalas={due} className="font-semibold text-red-ink" /> : tx("لا شيء", "Nothing")}</Fact>
          </dl>
          <div className="flex flex-wrap gap-2.5 max-sm:w-full max-sm:[&>*]:flex-1">
            <Button size="icon" aria-label={tx("تعديل البيانات", "Edit details")} title={tx("تعديل البيانات", "Edit details")} onClick={() => setOpen("edit")} className="max-sm:!flex-none">
              <Pencil className="size-4.5" aria-hidden />
            </Button>
            <Button look={isDoctor ? "line" : "main"} onClick={() => setOpen({ book: { patient: p, type: signed.length || data.appointments.some((a) => a.status === "done") ? "follow_up" : "new" } })}>
              <CalendarPlus className="size-4.5" aria-hidden />
              {tx("حجز موعد", "Book")}
            </Button>
            {isDoctor &&
              (inside ? (
                <Link to={`/visits/${inside.id}`} className={buttonClass({ look: "main" })}>
                  <Stethoscope className="size-4.5" aria-hidden />
                  {tx("أكمل الزيارة", "Continue the visit")}
                </Link>
              ) : (
                <Button look="main" busy={busyId === p.id} onClick={() => start({ patientId: p.id })}>
                  <Stethoscope className="size-4.5" aria-hidden />
                  {tx("ابدأ زيارة", "Start a visit")}
                </Button>
              ))}
          </div>
        </div>
        <Tabs
          label={tx("أقسام الملف", "Parts of the file")}
          value={tab}
          onChange={setTab}
          className="border-t border-b-0"
          options={[
            { value: "all", label: tx("نظرة عامة", "Overview"), icon: House },
            ...(isDoctor
              ? [
                  { value: "visits" as const, label: tx("الزيارات", "Visits"), icon: Stethoscope, count: signed.length },
                  { value: "rx" as const, label: tx("الوصفات", "Prescriptions"), icon: FileText, count: rx.length }
                ]
              : []),
            { value: "bookings", label: tx("المواعيد", "Bookings"), icon: CalendarDays, count: data.appointments.length },
            { value: "bills", label: tx("الفواتير", "Bills"), icon: ReceiptText, count: data.invoices.length }
          ]}
        />
      </Card>

      {tab === "all" && (
        <div className={cx("grid gap-5 lg:grid-cols-2", "xl:grid-cols-3")}>
          <About data={data} onAdd={() => setOpen("allergy")} />
          {isDoctor && <LastVisit visit={signed[0]} />}
          {isDoctor && (
            <Block title={tx("الزيارات السابقة", "Earlier visits")} more={signed.length > 5 ? () => setTab("visits") : undefined} empty={signed.length === 0 && tx("لا توجد زيارات سابقة.", "No earlier visits.")}>
              {signed.slice(0, 5).map((v) => (
                <Row key={v.id} to={`/visits/${v.id}`} icon={Stethoscope} title={v.diagnosis} note={`${f.date(v.startedAt)}${f.sep}${f.pair(TYPE[v.type])}`} />
              ))}
            </Block>
          )}
          {isDoctor && (
            <Block title={tx("الوصفات", "Prescriptions")} more={rx.length > 4 ? () => setTab("rx") : undefined} empty={rx.length === 0 && tx("لا توجد وصفات.", "No prescriptions.")}>
              {rx.slice(0, 4).map((r) => (
                <Row key={r.id} to={`/visits/${r.visitId}`} icon={FileText} tone="desk" title={r.items.map((i) => i.drug).join(f.sep)} note={`${f.date(r.issuedAt ?? "")}${f.sep}${tx(arCount(r.items.length, "دواء واحد", "دواءان", "أدوية", "دواءً"), `${r.items.length} medicines`)}`} off={Boolean(r.voidedAt)} />
              ))}
            </Block>
          )}
          <Block title={tx("المواعيد", "Bookings")} more={data.appointments.length > 4 ? () => setTab("bookings") : undefined} empty={data.appointments.length === 0 && tx("لا توجد مواعيد.", "No bookings.")}>
            {data.appointments.slice(0, 4).map((a) => (
              <Row key={a.id} onOpen={() => view(a.id)} icon={CalendarDays} tone="mute" title={`${f.date(a.startsAt)}${f.sep}${f.time(a.startsAt)}`} note={f.pair(TYPE[a.type])} end={<StatusTag status={a.status} />} />
            ))}
          </Block>
          <Block title={tx("الفواتير", "Bills")} more={data.invoices.length > 4 ? () => setTab("bills") : undefined} empty={data.invoices.length === 0 && tx("لا توجد فواتير.", "No bills.")}>
            {data.invoices.slice(0, 4).map((i) => (
              <Row key={i.id} onOpen={() => setOpen({ pay: i.id })} icon={ReceiptText} tone="done" title={<Money halalas={i.total} />} note={`${tx("فاتورة", "Bill")} ${i.invoiceNo}${f.sep}${f.date(i.createdAt)}`} end={<PaidTag bill={i} />} />
            ))}
          </Block>
        </div>
      )}

      {tab === "visits" &&
        (signed.length === 0 ? (
          <Card flush>
            <Empty icon={ClipboardList} title={tx("لا توجد زيارات سابقة.", "No earlier visits.")} />
          </Card>
        ) : (
          <ol className="flex flex-col gap-3">
            {signed.map((v, i) => (
              <VisitCard key={v.id} visit={v} open={i === 0} />
            ))}
          </ol>
        ))}

      {tab === "rx" && <RxList list={rx} />}

      {tab === "bookings" && (
        <Card flush>
          {data.appointments.length === 0 && <Empty icon={CalendarDays} title={tx("لا توجد مواعيد.", "No bookings.")} />}
          <ul className="p-2 sm:p-3">
            {data.appointments.map((a) => (
              <Row key={a.id} onOpen={() => view(a.id)} icon={CalendarDays} tone="mute" title={`${f.dayLong(dayOf(a.startsAt))} ${dayOf(a.startsAt).slice(0, 4)}${f.sep}${f.time(a.startsAt)}`} note={`${f.pair(TYPE[a.type])}${a.note ? `${f.sep}${a.note}` : ""}`} end={<StatusTag status={a.status} />} />
            ))}
          </ul>
        </Card>
      )}

      {tab === "bills" && (
        <Card flush>
          {data.invoices.length === 0 && <Empty icon={ReceiptText} title={tx("لا توجد فواتير.", "No bills.")} />}
          <ul className="p-2 sm:p-3">
            {data.invoices.map((i) => (
              <Row
                key={i.id}
                onOpen={() => setOpen({ pay: i.id })}
                icon={ReceiptText}
                tone="done"
                title={<Money halalas={i.total} />}
                note={`${tx("فاتورة", "Bill")} ${i.invoiceNo}${f.sep}${f.date(i.createdAt)}`}
                end={
                  <>
                    {i.due > 0 && <span className="font-medium text-red-ink max-sm:hidden">{tx("متبقي", "Owes")} <Money halalas={i.due} /></span>}
                    <PaidTag bill={i} />
                  </>
                }
              />
            ))}
          </ul>
        </Card>
      )}

      {open === "edit" && <PatientDialog file={p} canSeeMedical={isDoctor} onClose={() => setOpen(null)} />}
      {open === "allergy" && <AllergyDialog patientId={p.id} onClose={() => setOpen(null)} />}
      {viewed && <AppointmentDialog appointment={{ ...viewed, patient: p }} onClose={() => setOpen(null)} onPay={(pay) => setOpen({ pay })} onBook={(book) => setOpen({ book })} />}
      {open && typeof open === "object" && "pay" in open && <InvoiceDialog id={open.pay} onClose={() => setOpen(null)} />}
      {open && typeof open === "object" && "book" in open && <BookingDialog {...open.book} onClose={() => setOpen(null)} />}
    </div>
  );
}

const Fact = ({ label, children }: { label: string; children: ReactNode }) => (
  <div className="min-w-0">
    <dt className="text-sm text-ink-3">{label}</dt>
    <dd className="font-medium">{children}</dd>
  </div>
);

/** What to know before anything else: allergies first, then conditions and notes. */
function About({ data, onAdd }: { data: PatientFile; onAdd: () => void }) {
  const { tx, name } = useLang();
  const f = useFormat();
  const { isDoctor } = useSession();
  const p = data.patient;
  return (
    <Card
      title={tx("تنبيهات وملاحظات", "Alerts and notes")}
      action={
        <button type="button" onClick={onAdd} className={buttonClass({ look: "quiet", size: "sm" }, "-me-3 !text-brand-ink")}>
          <Plus className="size-4" aria-hidden />
          {tx("إضافة حساسية", "Add allergy")}
        </button>
      }
    >
      <div className="flex flex-col gap-5">
        <div>
          <h3 className="mb-1.5 text-sm text-ink-3">{tx("الحساسية", "Allergies")}</h3>
          {p.allergies.length === 0 ? <p className="font-medium">{tx("لا توجد حساسية مسجلة", "No allergies recorded")}</p> : <ul className="flex flex-col gap-2">{p.allergies.map((a) => <AllergyRow key={a.id} patientId={p.id} allergy={a} canRemove={isDoctor} />)}</ul>}
        </div>
        <dl className="flex flex-col gap-4">
          {isDoctor && <Fact label={tx("أمراض مزمنة", "Long-term conditions")}>{p.conditions.join(f.sep) || tx("لا توجد", "None recorded")}</Fact>}
          <Fact label={tx("ملاحظة للاستقبال", "Note for the desk")}>{p.note || tx("لا توجد", "None")}</Fact>
          {data.family.length > 0 && (
            <Fact label={tx("على نفس الجوال", "Same mobile")}>
              {data.family.map((m, i) => (
                <span key={m.id}>
                  {i > 0 && f.sep}
                  <Link to={`/patients/${m.id}`} className="text-brand-ink hover:underline">
                    {name(m)}
                  </Link>
                </span>
              ))}
            </Fact>
          )}
        </dl>
      </div>
    </Card>
  );
}

function LastVisit({ visit: v }: { visit: Visit | undefined }) {
  const { tx } = useLang();
  const f = useFormat();
  if (!v) {
    return (
      <Card title={tx("آخر زيارة", "Last visit")}>
        <p className="text-ink-2">{tx("لم يزر العيادة بعد.", "Has not visited yet.")}</p>
      </Card>
    );
  }
  const items = v.prescriptions.filter((r) => r.issuedAt && !r.voidedAt).flatMap((r) => r.items);
  return (
    <Card title={tx("آخر زيارة", "Last visit")} action={<span className="text-sm text-ink-3">{f.date(v.startedAt)}</span>}>
      <div className="flex h-full flex-col gap-4">
        <dl className="flex flex-col gap-4">
          <Fact label={tx("التشخيص", "Diagnosis")}>{v.diagnosis}</Fact>
          {v.complaint && <Fact label={tx("الشكوى", "Complaint")}><span className="line-clamp-2 font-normal">{v.complaint}</span></Fact>}
          {items.length > 0 && (
            <Fact label={tx("الأدوية", "Medicines")}>
              <ul className="font-normal">
                {items.slice(0, 3).map((i, n) => (
                  <li key={n}>
                    <RxLine item={i} />
                  </li>
                ))}
              </ul>
            </Fact>
          )}
        </dl>
        <Link to={`/visits/${v.id}`} className={buttonClass({}, "mt-auto self-start")}>
          {tx("فتح الزيارة", "Open the visit")}
        </Link>
      </div>
    </Card>
  );
}

function Block({ title, more, empty, children }: { title: string; more?: () => void; empty: string | false; children: ReactNode }) {
  const { tx } = useLang();
  return (
    <Card
      title={title}
      flush
      action={
        more && (
          <button type="button" onClick={more} className="text-sm font-medium text-brand-ink hover:underline">
            {tx("عرض الكل", "View all")}
          </button>
        )
      }
    >
      {empty ? <p className="px-5 pb-5 text-ink-2 sm:px-6">{empty}</p> : <ul className="px-3 pb-3 sm:px-4 sm:pb-4">{children}</ul>}
    </Card>
  );
}

function Row({ icon, tone = "brand", title, note, end, to, onOpen, off }: { icon: typeof House; tone?: "brand" | "mute" | "desk" | "done"; title: ReactNode; note: ReactNode; end?: ReactNode; to?: string; onOpen?: () => void; off?: boolean }) {
  const inner = (
    <>
      <IconDisc icon={icon} tone={tone} className="!rounded-field" />
      <span className="min-w-0 flex-1">
        <span className={cx("block truncate font-medium", off && "text-ink-3 line-through")}>{title}</span>
        <span className="block truncate text-sm text-ink-3">{note}</span>
      </span>
      {end && <span className="flex shrink-0 items-center gap-3">{end}</span>}
    </>
  );
  const look = "flex w-full items-center gap-3 rounded-field px-2 py-2 text-start transition-colors hover:bg-ground";
  return (
    <li>
      {to ? (
        <Link to={to} className={look}>
          {inner}
        </Link>
      ) : (
        <button type="button" onClick={onOpen} className={look}>
          {inner}
        </button>
      )}
    </li>
  );
}

function RxList({ list }: { list: (Prescription & { diagnosis: string; visitId: string })[] }) {
  const { tx } = useLang();
  const f = useFormat();
  if (list.length === 0) {
    return (
      <Card flush>
        <Empty icon={FileText} title={tx("لا توجد وصفات.", "No prescriptions.")} />
      </Card>
    );
  }
  return (
    <ul className="grid gap-5 lg:grid-cols-2">
      {list.map((r) => (
        <li key={r.id}>
          <Card className="h-full" title={tx(`وصفة ${r.rxNo}`, `Prescription ${r.rxNo}`)} action={<span className="text-sm text-ink-3">{f.date(r.issuedAt ?? "")}</span>}>
            <div className="flex h-full flex-col gap-3">
              <p className="text-ink-2">
                {r.diagnosis}
                {r.voidedAt && <span className={cx(pill, "ms-2 bg-red-soft text-red-ink")}>{tx("ملغاة", "Cancelled")}</span>}
              </p>
              <ul className={cx("flex flex-col gap-1", r.voidedAt && "text-ink-3 line-through")}>
                {r.items.map((i, n) => (
                  <li key={n}>
                    <RxLine item={i} note />
                  </li>
                ))}
              </ul>
              <div className="mt-auto flex gap-2.5 pt-1">
                {!r.voidedAt && (
                  <a href={`/print/rx/${r.id}`} target="_blank" rel="noreferrer" className={buttonClass({ size: "sm" })}>
                    {tx("طباعة", "Print")}
                  </a>
                )}
                <Link to={`/visits/${r.visitId}`} className={buttonClass({ size: "sm", look: "quiet" })}>
                  {tx("فتح الزيارة", "Open the visit")}
                </Link>
              </div>
            </div>
          </Card>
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
    <li className="flex min-h-11 items-center justify-between gap-3 rounded-field bg-red-soft ps-3.5 pe-1.5 text-red-ink">
      <span className="min-w-0 py-1.5">
        <span className="font-semibold">{f.allergy(allergy)}</span>
        {allergy.reaction && `: ${allergy.reaction}`}
      </span>
      {canRemove &&
        (sure ? (
          <span className="flex shrink-0 gap-1">
            <Button size="sm" look="danger" busy={remove.isPending} onClick={() => remove.mutate(undefined, { onError: fail })}>
              {tx("حذف", "Remove")}
            </Button>
            <Button size="sm" look="quiet" onClick={() => setSure(false)}>
              {tx("لا", "No")}
            </Button>
          </span>
        ) : (
          <button type="button" className="grid size-9 shrink-0 place-items-center rounded-field hover:bg-card" aria-label={tx(`حذف حساسية ${allergy.substance}`, `Remove ${allergy.substance} allergy`)} onClick={() => setSure(true)}>
            <X className="size-4.5" aria-hidden />
          </button>
        ))}
    </li>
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

export function VisitCard({ visit: v, open, slim }: { visit: Visit; open?: boolean; slim?: boolean }) {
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
      <details open={open} className={cx("group overflow-hidden rounded-card border border-line bg-card", !slim && "shadow-card")}>
        <summary className={cx("flex list-none items-center gap-3 hover:bg-ground", slim ? "px-4 py-3" : "px-5 py-4 sm:px-6")}>
          <span className="min-w-0 flex-1">
            <span className="block font-semibold">{v.diagnosis}</span>
            <span className="block text-sm text-ink-3">
              {f.date(v.startedAt)}{f.sep}{f.pair(TYPE[v.type])}
            </span>
          </span>
          <ChevronDown className="size-5 shrink-0 text-ink-3 transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <div className={cx("flex flex-col gap-4 border-t border-line", slim ? "px-4 py-4" : "px-5 py-5 sm:px-6")}>
          <dl className={cx("grid gap-x-8 gap-y-4", !slim && "lg:grid-cols-2")}>
            {v.complaint && <Text label={tx("الشكوى", "Complaint")}>{v.complaint}</Text>}
            {(v.findings || vitals.length > 0) && (
              <Text label={tx("الفحص", "Findings")}>
                {vitals.length > 0 && <span className="block">{vitals.join(f.sep)}</span>}
                {v.findings}
              </Text>
            )}
            {v.plan && <Text label={tx("الخطة", "Plan")}>{v.plan}</Text>}
            {rx.map((r) => (
              <Text key={r.id} label={tx(`وصفة ${r.rxNo}`, `Prescription ${r.rxNo}`)}>
                <ul>
                  {r.items.map((i, n) => (
                    <li key={n}>
                      <RxLine item={i} />
                    </li>
                  ))}
                </ul>
              </Text>
            ))}
          </dl>
          <Link to={`/visits/${v.id}`} className={buttonClass({ size: "sm" }, "self-start")}>
            {tx("فتح الزيارة", "Open the visit")}
          </Link>
        </div>
      </details>
    </li>
  );
}

const Text = ({ label, children }: { label: string; children: ReactNode }) => (
  <div>
    <dt className="text-sm text-ink-3">{label}</dt>
    <dd className="max-w-[70ch] whitespace-pre-line">{children}</dd>
  </div>
);

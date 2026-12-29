import { Banknote, Building2, Clock, History, Plus, UsersRound, X } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { clinicInput, fieldErrors, staffInput } from "../../shared/schemas.js";
import { formatRiyals, parseRiyals } from "../../shared/money.js";
import { toMinute } from "../../shared/time.js";
import type { Clinic, StaffMember } from "../../shared/types.js";
import { ApiProblem, send, useChange, useEvents, useStaff } from "../lib/api.js";
import { fieldText } from "../lib/errors.js";
import { ROLE, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { Avatar, Button, Card, chip, cx, Dialog, Field, Loading, Ltr, PageHead } from "../ui/kit.js";
import { Mark } from "../ui/logo.js";
import { useToast } from "../ui/toast.js";

type Section = "clinic" | "hours" | "fees" | "staff" | "log";

export default function SettingsPage() {
  const { tx } = useLang();
  const { clinic } = useSession();
  const [at, setAt] = useState<Section>("clinic");
  const sections: { value: Section; label: string; icon: typeof Plus }[] = [
    { value: "clinic", label: tx("بيانات العيادة", "Clinic details"), icon: Building2 },
    { value: "hours", label: tx("ساعات العمل", "Opening hours"), icon: Clock },
    { value: "fees", label: tx("الأسعار والضريبة", "Fees and VAT"), icon: Banknote },
    { value: "staff", label: tx("العاملون", "Staff"), icon: UsersRound },
    { value: "log", label: tx("آخر ما حدث", "Latest activity"), icon: History }
  ];
  return (
    <div className="flex flex-col gap-5">
      <PageHead title={tx("الإعدادات", "Settings")} sub={tx("ما يظهر على الوصفات والإيصالات، ومتى تعمل العيادة", "What prints on your papers, and when the clinic works")} />
      <div className="grid items-start gap-5 lg:grid-cols-[16rem_minmax(0,1fr)]">
        <nav aria-label={tx("أقسام الإعدادات", "Settings sections")} className="flex gap-1 rounded-card border border-line bg-card p-2 shadow-card max-lg:overflow-x-auto lg:flex-col" style={{ scrollbarWidth: "none" }}>
          {sections.map((x) => (
            <button key={x.value} type="button" aria-current={at === x.value ? "page" : undefined} onClick={() => setAt(x.value)} className={cx("flex min-h-11.5 items-center gap-3 rounded-field px-3.5 text-start font-medium whitespace-nowrap transition-colors", at === x.value ? "bg-brand-soft text-brand-ink" : "text-ink-2 hover:bg-ground hover:text-ink")}>
              <x.icon className="size-5" strokeWidth={1.8} aria-hidden />
              {x.label}
            </button>
          ))}
        </nav>
        <ClinicForm clinic={clinic} at={at} onShow={setAt} />
        {at === "staff" && <Staff />}
        {at === "log" && <Log />}
      </div>
    </div>
  );
}

const riyals = (h: number) => formatRiyals(h).replaceAll(",", "");
const TEXT_FIELDS = ["nameAr", "nameEn", "specialtyAr", "specialtyEn", "addressAr", "addressEn", "phone"] as const;
const FEES = ["feeNew", "feeFollowUp", "feeProcedure"] as const;

/** One form behind three sections, so moving between them never loses what was typed. */
function ClinicForm({ clinic, at, onShow }: { clinic: Clinic; at: Section; onShow: (s: Section) => void }) {
  const { tx, lang } = useLang();
  const f = useFormat();
  const { say, fail } = useToast();
  const [v, setV] = useState(() => ({
    ...clinic,
    feeNew: riyals(clinic.feeNew),
    feeFollowUp: riyals(clinic.feeFollowUp),
    feeProcedure: riyals(clinic.feeProcedure)
  }));
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [changed, setChanged] = useState(false);
  const set = (part: Partial<typeof v>) => {
    setV((old) => ({ ...old, ...part }));
    setChanged(true);
    setErrors({});
  };
  const refuse = (found: Record<string, string>) => {
    setErrors(found);
    const keys = Object.keys(found);
    if (keys.some((k) => (TEXT_FIELDS as readonly string[]).includes(k))) onShow("clinic");
    else if (keys.some((k) => k.startsWith("shifts") || k === "workDays" || k === "slotMinutes")) onShow("hours");
    else onShow("fees");
  };
  const save = useChange(
    (body: unknown) => send("PUT", "/clinic", body),
    () => {
      setChanged(false);
      say(tx("حُفظت الإعدادات", "Settings saved"));
    }
  );
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const fees = Object.fromEntries(FEES.map((k) => [k, parseRiyals(v[k])]));
    const body = { ...v, ...fees };
    const checked = clinicInput.safeParse(body);
    if (!checked.success) {
      const found = fieldErrors(checked.error);
      for (const k of FEES) if (fees[k] === null) found[k] = "amount";
      refuse(found);
      return;
    }
    save.mutate(checked.data, { onError: (error) => (error instanceof ApiProblem && error.code === "invalid" ? refuse(error.fields) : fail(error)) });
  };
  const labels: Record<(typeof TEXT_FIELDS)[number], string> = {
    nameAr: tx("اسم العيادة بالعربية", "Clinic name in Arabic"),
    nameEn: tx("اسم العيادة بالإنجليزية", "Clinic name in English"),
    specialtyAr: tx("التخصص بالعربية", "Specialty in Arabic"),
    specialtyEn: tx("التخصص بالإنجليزية", "Specialty in English"),
    phone: tx("هاتف العيادة", "Clinic phone"),
    addressAr: tx("العنوان بالعربية", "Address in Arabic"),
    addressEn: tx("العنوان بالإنجليزية", "Address in English")
  };
  const feeLabels: Record<(typeof FEES)[number], string> = { feeNew: tx("كشف", "Consultation"), feeFollowUp: tx("مراجعة", "Follow-up"), feeProcedure: tx("إجراء", "Procedure") };
  const perDay = v.shifts.reduce((n, [from, to]) => n + Math.max(0, Math.floor((toMinute(to) - toMinute(from)) / v.slotMinutes) || 0), 0);
  if (at === "staff" || at === "log") return null;

  return (
    <form noValidate onSubmit={submit}>
      <Card flush>
        {at === "clinic" && (
          <Panel title={tx("بيانات العيادة", "Clinic details")} text={tx("تظهر في أعلى كل وصفة وإيصال.", "They print at the top of every prescription and receipt.")}>
            <div className="grid gap-x-8 gap-y-5 2xl:grid-cols-[minmax(0,1fr)_24rem]">
              <div className="grid content-start gap-x-5 gap-y-5 sm:grid-cols-2">
                {TEXT_FIELDS.map((k) => (
                  <Field key={k} label={labels[k]} error={fieldText(errors[k], tx)}>
                    {(p) => <input {...p} className="field" dir={k.endsWith("Ar") ? "rtl" : "ltr"} value={v[k]} onChange={(e) => set({ [k]: e.target.value })} />}
                  </Field>
                ))}
              </div>
              <div className="self-start rounded-card bg-ground p-5">
                <p className="mb-3 text-sm text-ink-3">{tx("هكذا تظهر على الورق", "How it looks on paper")}</p>
                <div className="rounded-field border border-line bg-card p-5">
                  <div className="flex items-start justify-between gap-3 border-b-2 border-brand pb-3">
                    <div className="min-w-0">
                      <p className="text-title font-bold text-brand-ink">{(lang === "ar" ? v.nameAr : v.nameEn) || "-"}</p>
                      <p className="text-sm">{lang === "ar" ? v.specialtyAr : v.specialtyEn}</p>
                      <p className="text-sm text-ink-3">{lang === "ar" ? v.addressAr : v.addressEn}</p>
                      <p className="text-sm text-ink-3">
                        <Ltr>{v.phone}</Ltr>
                      </p>
                    </div>
                    <Mark className="size-9 shrink-0" />
                  </div>
                  <p className="pt-3 font-semibold">{tx("وصفة طبية", "Prescription")}</p>
                </div>
              </div>
            </div>
          </Panel>
        )}

        {at === "hours" && (
          <Panel title={tx("ساعات العمل", "Opening hours")} text={tx("منها تُحسب الأوقات المتاحة للحجز.", "Free booking times come from these.")}>
            <div className="flex flex-col gap-6">
              <fieldset>
                <legend className="mb-1.5 text-sm font-medium text-ink-2">{tx("أيام العمل", "Working days")}</legend>
                <div className="flex flex-wrap gap-2">
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => {
                    const on = v.workDays.includes(d);
                    return (
                      <button key={d} type="button" aria-pressed={on} onClick={() => set({ workDays: on ? v.workDays.filter((x) => x !== d) : [...v.workDays, d].sort() })} className={chip(on, "min-h-11 px-5")}>
                        {f.weekdayName(d)}
                      </button>
                    );
                  })}
                </div>
                {errors.workDays && <p className="mt-1.5 text-sm font-medium text-red-ink">{tx("اختر يومًا على الأقل", "Pick at least one day")}</p>}
              </fieldset>
              <div className="flex flex-col gap-3">
                {v.shifts.map(([from, to], i) => (
                  <div key={i}>
                    <div className="flex items-end gap-3">
                      <Field label={tx("من", "From")} className="w-44">{(p) => <input {...p} type="time" className="field" value={from} onChange={(e) => set({ shifts: v.shifts.map((s, j) => (j === i ? [e.target.value, s[1]] : s)) })} />}</Field>
                      <Field label={tx("إلى", "To")} className="w-44">{(p) => <input {...p} type="time" className="field" value={to} onChange={(e) => set({ shifts: v.shifts.map((s, j) => (j === i ? [s[0], e.target.value] : s)) })} />}</Field>
                      {v.shifts.length > 1 && (
                        <Button look="quiet" size="icon" aria-label={tx("حذف الفترة", "Remove this period")} onClick={() => set({ shifts: v.shifts.filter((_, j) => j !== i) })}>
                          <X className="size-4.5" aria-hidden />
                        </Button>
                      )}
                    </div>
                    {Object.keys(errors).some((k) => k.startsWith(`shifts.${i}`)) && <p className="mt-1.5 text-sm font-medium text-red-ink">{tx("وقت النهاية يجب أن يكون بعد البداية وبدون تداخل", "The end must come after the start, with no overlap")}</p>}
                  </div>
                ))}
                {v.shifts.length < 3 && (
                  <Button size="sm" look="soft" className="self-start" onClick={() => set({ shifts: [...v.shifts, ["", ""]] })}>
                    <Plus className="size-4" aria-hidden />
                    {tx("فترة أخرى", "Another period")}
                  </Button>
                )}
              </div>
              <div className="flex flex-wrap items-end gap-x-5 gap-y-3">
                <Field label={tx("مدة الموعد", "Booking length")} className="w-44">
                  {(p) => (
                    <select {...p} className="field" value={v.slotMinutes} onChange={(e) => set({ slotMinutes: Number(e.target.value) })}>
                      {[10, 15, 20, 30, 45, 60].map((n) => (
                        <option key={n} value={n}>
                          {tx(`${n} دقيقة`, `${n} minutes`)}
                        </option>
                      ))}
                    </select>
                  )}
                </Field>
                {perDay > 0 && <p className="flex min-h-11 items-center text-ink-2">{tx(`يعني ${perDay} موعدًا في يوم العمل.`, `That makes ${perDay} bookings a day.`)}</p>}
              </div>
            </div>
          </Panel>
        )}

        {at === "fees" && (
          <Panel title={tx("الأسعار والضريبة", "Fees and VAT")} text={tx("تُضاف إلى الفاتورة وحدها عند توقيع الزيارة.", "Added to the bill on their own when a visit is signed.")}>
            <div className="grid max-w-3xl gap-5 sm:grid-cols-3">
              {FEES.map((k) => (
                <Field key={k} label={`${feeLabels[k]} ${tx("بالريال", "in SAR")}`} error={fieldText(errors[k], tx)}>
                  {(p) => <input {...p} dir="ltr" inputMode="decimal" className="field text-lg font-semibold" value={v[k]} onChange={(e) => set({ [k]: e.target.value })} />}
                </Field>
              ))}
            </div>
            <label className="mt-6 flex max-w-3xl cursor-pointer items-start gap-3.5 rounded-card border border-line p-4 hover:bg-ground">
              <input type="checkbox" className="mt-1 size-5" checked={v.vatEnabled} onChange={(e) => set({ vatEnabled: e.target.checked })} />
              <span>
                <span className="font-medium">{tx("العيادة مسجلة في ضريبة القيمة المضافة", "The clinic is registered for VAT")}</span>
                <span className="block text-sm text-ink-3">{tx("تُضاف 15% على غير السعودي، وتتحملها الدولة عن المواطن.", "15% is added for non-Saudis. The state bears it for citizens.")}</span>
              </span>
            </label>
          </Panel>
        )}
        <footer className="flex flex-wrap items-center justify-end gap-x-5 gap-y-2 border-t border-line px-5 py-4 sm:px-6">
          <p role="status" className="me-auto text-ink-2">{changed && tx("عندك تعديلات لم تُحفظ", "You have unsaved changes")}</p>
          <Button look="main" type="submit" busy={save.isPending} disabled={!changed}>
            {tx("حفظ الإعدادات", "Save settings")}
          </Button>
        </footer>
      </Card>
    </form>
  );
}

const Panel = ({ title, text, action, children }: { title: string; text: string; action?: ReactNode; children: ReactNode }) => (
  <div className="p-5 sm:p-6">
    <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
      <div>
        <h2 className="text-title font-semibold">{title}</h2>
        <p className="text-ink-2">{text}</p>
      </div>
      {action}
    </div>
    {children}
  </div>
);

function Staff() {
  const { tx } = useLang();
  const staff = useStaff();
  const [adding, setAdding] = useState(false);
  return (
    <Card flush>
      <Panel
        title={tx("العاملون", "Staff")}
        text={tx("الاستقبال يحجز ويحصّل، ولا يرى التشخيص ولا الوصفات.", "Reception books and takes payments, and never sees diagnoses or prescriptions.")}
        action={
          <Button look="soft" onClick={() => setAdding(true)}>
            <Plus className="size-4.5" aria-hidden />
            {tx("موظف استقبال", "Receptionist")}
          </Button>
        }
      >
        {!staff.data ? <Loading rows={2} /> : <ul className="-my-3">{staff.data.map((s) => <StaffRow key={s.id} s={s} />)}</ul>}
      </Panel>
      {adding && <AddStaff onClose={() => setAdding(false)} />}
    </Card>
  );
}

function StaffRow({ s }: { s: StaffMember }) {
  const { tx, name } = useLang();
  const f = useFormat();
  const { clinic } = useSession();
  const { fail } = useToast();
  const toggle = useChange(() => send("POST", `/staff/${s.id}/active`, { active: !s.isActive }));
  return (
    <li className="flex items-center gap-3.5 border-t border-line py-3.5 first:border-t-0">
      <Avatar id={s.id} name={name(s)} className="size-11" />
      <span className={cx("min-w-0 flex-1", !s.isActive && "text-ink-3")}>
        <span className="block font-medium">{name(s)}</span>
        <span className="block truncate text-sm text-ink-3">
          {f.pair(ROLE[s.role])}
          {!s.isActive && tx("، موقوف", ", switched off")}
          {!clinic.isDemo && (
            <>
              {f.sep}
              <Ltr>{s.email}</Ltr>
            </>
          )}
        </span>
      </span>
      {s.role === "reception" && (
        <Button size="sm" look="quiet" busy={toggle.isPending} onClick={() => toggle.mutate(undefined, { onError: fail })}>
          {s.isActive ? tx("إيقاف", "Switch off") : tx("تفعيل", "Switch on")}
        </Button>
      )}
    </li>
  );
}

function AddStaff({ onClose }: { onClose: () => void }) {
  const { tx } = useLang();
  const { say, fail } = useToast();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const save = useChange(
    (body: unknown) => send("POST", "/staff", body),
    () => {
      say(tx("أُضيف الموظف", "Receptionist added"));
      onClose();
    }
  );
  const submit = (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const body = Object.fromEntries(new FormData(e.currentTarget));
    const checked = staffInput.safeParse(body);
    if (!checked.success) return setErrors(fieldErrors(checked.error));
    save.mutate(body, { onError: (error) => (error instanceof ApiProblem && error.code === "email_used" ? setErrors({ email: "email_used" }) : fail(error)) });
  };
  const err = (k: string) => (errors[k] === "email_used" ? tx("هذا البريد مستخدم من قبل", "This email is already in use") : fieldText(errors[k], tx));
  return (
    <Dialog
      title={tx("موظف استقبال جديد", "New receptionist")}
      onClose={onClose}
      footer={
        <Button look="main" type="submit" form="staff" busy={save.isPending}>
          {tx("إضافة", "Add")}
        </Button>
      }
    >
      <form id="staff" noValidate onSubmit={submit} onChange={() => setErrors({})} className="flex flex-col gap-4">
        <Field label={tx("الاسم بالعربية", "Name in Arabic")} error={err("nameAr")}>{(p) => <input {...p} name="nameAr" className="field" dir="rtl" autoFocus />}</Field>
        <Field label={tx("الاسم بالإنجليزية (اختياري)", "Name in English (optional)")} error={err("nameEn")}>{(p) => <input {...p} name="nameEn" className="field" dir="ltr" />}</Field>
        <Field label={tx("البريد الإلكتروني", "Email")} error={err("email")}>{(p) => <input {...p} name="email" type="email" className="field" dir="ltr" autoComplete="off" />}</Field>
        <Field label={tx("كلمة مرور للدخول", "Sign-in password")} error={err("password")} hint={tx("10 أحرف على الأقل، وسلّمها للموظف بنفسك", "At least 10 characters. Hand it over yourself")}>{(p) => <input {...p} name="password" type="text" className="field" dir="ltr" autoComplete="off" />}</Field>
      </form>
    </Dialog>
  );
}

const ACTION: Record<string, [string, string]> = {
  booked: ["حجز موعدًا", "Booked"],
  walk_in: ["سجّل حضورًا بدون موعد", "Added a walk-in"],
  arrived: ["سجّل الوصول", "Marked arrived"],
  no_show: ["سجّل عدم الحضور", "Marked did not come"],
  cancelled: ["ألغى موعدًا", "Cancelled a booking"],
  done: ["أنهى بدون دفع كامل", "Closed without full payment"],
  invoice_edited: ["عدّل فاتورة", "Edited a bill"],
  paid: ["استلم دفعة", "Took a payment"],
  payment_voided: ["ألغى دفعة", "Cancelled a payment"],
  clinic_edited: ["عدّل إعدادات العيادة", "Changed clinic settings"],
  staff_added: ["أضاف موظفًا", "Added staff"],
  staff_on: ["فعّل موظفًا", "Switched staff on"],
  staff_off: ["أوقف موظفًا", "Switched staff off"],
  patient_added: ["سجّل مريضًا", "Registered a patient"],
  patient_edited: ["عدّل بيانات مريض", "Edited a patient"],
  allergy_added: ["أضاف حساسية", "Added an allergy"],
  allergy_removed: ["حذف حساسية", "Removed an allergy"],
  allergy_overridden: ["صرف دواء رغم الحساسية", "Prescribed despite an allergy"],
  visit_signed: ["وقّع زيارة", "Signed a visit"],
  addendum: ["أضاف ملحقًا", "Added a note"],
  rx_issued: ["أصدر وصفة", "Issued a prescription"],
  rx_voided: ["ألغى وصفة", "Cancelled a prescription"]
};

function Log() {
  const { tx, lang } = useLang();
  const f = useFormat();
  const events = useEvents();
  return (
    <Card flush>
      <Panel title={tx("آخر ما حدث", "Latest activity")} text={tx("من فعل ماذا ومتى. لا يُحذف منه شيء.", "Who did what, and when. Nothing here is ever deleted.")}>
        {!events.data ? (
          <Loading rows={5} />
        ) : events.data.length === 0 ? (
          <p className="text-ink-2">{tx("لم يحدث شيء بعد.", "Nothing yet.")}</p>
        ) : (
          <ol className="-my-3">
            {events.data.map((e) => (
              <li key={e.id} className="flex flex-wrap items-baseline justify-between gap-x-6 border-t border-line py-3 first:border-t-0">
                <p>
                  <span className="font-medium">{tx(...(ACTION[e.action] ?? [e.action, e.action]))}</span>
                  {e.subject && <span className="text-ink-2">: {e.subject}</span>}
                </p>
                <p className="text-sm text-ink-3">
                  {lang === "ar" ? e.byAr : e.byEn || e.byAr}{f.sep}{f.date(e.createdAt)} {f.time(e.createdAt)}
                </p>
              </li>
            ))}
          </ol>
        )}
      </Panel>
    </Card>
  );
}

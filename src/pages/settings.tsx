import { Plus, X } from "lucide-react";
import { type FormEvent, type ReactNode, useState } from "react";
import { clinicInput, fieldErrors, staffInput } from "../../shared/schemas.js";
import { formatRiyals, parseRiyals } from "../../shared/money.js";
import type { Clinic, StaffMember } from "../../shared/types.js";
import { ApiProblem, send, useChange, useEvents, useStaff } from "../lib/api.js";
import { fieldText } from "../lib/errors.js";
import { ROLE, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { Button, cx, Dialog, Field, Loading, Ltr } from "../ui/kit.js";
import { useToast } from "../ui/toast.js";

export default function SettingsPage() {
  const { tx } = useLang();
  const { clinic } = useSession();
  return (
    <div className="flex flex-col gap-5">
      <h1 className="text-2xl font-semibold lg:text-3xl">{tx("الإعدادات", "Settings")}</h1>
      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1.5fr)_minmax(20rem,1fr)]">
        <ClinicForm clinic={clinic} />
        <div className="flex flex-col gap-5">
          <Staff />
          <Log />
        </div>
      </div>
    </div>
  );
}

const Block = ({ title, action, children }: { title: string; action?: ReactNode; children: ReactNode }) => (
  <section className="rounded-carton bg-carton p-5 sm:p-7">
    <div className="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-2">
      <h2 className="text-xl font-semibold">{title}</h2>
      {action}
    </div>
    {children}
  </section>
);

const riyals = (h: number) => formatRiyals(h).replaceAll(",", "");
const TEXT_FIELDS = ["nameAr", "nameEn", "specialtyAr", "specialtyEn", "phone", "addressAr", "addressEn"] as const;
const FEES = ["feeNew", "feeFollowUp", "feeProcedure"] as const;

function ClinicForm({ clinic }: { clinic: Clinic }) {
  const { tx } = useLang();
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
      setErrors(found);
      return;
    }
    save.mutate(checked.data, { onError: (error) => (error instanceof ApiProblem && error.code === "invalid" ? setErrors(error.fields) : fail(error)) });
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

  return (
    <form noValidate onSubmit={submit} className="flex flex-col gap-5">
      <Block title={tx("بيانات العيادة", "Clinic details")}>
        <div className="grid gap-4 sm:grid-cols-2">
          {TEXT_FIELDS.map((k) => (
            <Field key={k} label={labels[k]} error={fieldText(errors[k], tx)} className={k === "phone" ? "sm:col-span-2 sm:max-w-xs" : ""}>
              {(p) => <input {...p} className="field" dir={k.endsWith("Ar") ? "rtl" : "ltr"} value={v[k]} onChange={(e) => set({ [k]: e.target.value })} />}
            </Field>
          ))}
        </div>
      </Block>

      <Block title={tx("ساعات العمل", "Opening hours")}>
        <div className="flex flex-col gap-5">
          <fieldset>
            <legend className="mb-1.5 text-sm font-medium text-ink-2">{tx("أيام العمل", "Working days")}</legend>
            <div className="flex flex-wrap gap-1.5">
              {[0, 1, 2, 3, 4, 5, 6].map((d) => {
                const on = v.workDays.includes(d);
                return (
                  <button key={d} type="button" aria-pressed={on} onClick={() => set({ workDays: on ? v.workDays.filter((x) => x !== d) : [...v.workDays, d].sort() })} className={cx("min-h-10.5 rounded-full border px-4 text-sm font-medium transition-colors", on ? "border-green bg-green text-white" : "border-line-2 bg-carton text-ink-2 hover:border-ink-3")}>
                    {f.weekdayName(d)}
                  </button>
                );
              })}
            </div>
            {errors.workDays && <p className="mt-1.5 text-sm font-medium text-red">{tx("اختر يومًا على الأقل", "Pick at least one day")}</p>}
          </fieldset>
          <div className="flex flex-col gap-3">
            {v.shifts.map(([from, to], i) => (
              <div key={i}>
                <div className="flex items-end gap-2">
                  <Field label={tx("من", "From")} className="w-36">{(p) => <input {...p} type="time" className="field" value={from} onChange={(e) => set({ shifts: v.shifts.map((s, j) => (j === i ? [e.target.value, s[1]] : s)) })} />}</Field>
                  <Field label={tx("إلى", "To")} className="w-36">{(p) => <input {...p} type="time" className="field" value={to} onChange={(e) => set({ shifts: v.shifts.map((s, j) => (j === i ? [s[0], e.target.value] : s)) })} />}</Field>
                  {v.shifts.length > 1 && (
                    <Button look="quiet" size="icon" aria-label={tx("حذف الفترة", "Remove this period")} onClick={() => set({ shifts: v.shifts.filter((_, j) => j !== i) })}>
                      <X className="size-4.5" aria-hidden />
                    </Button>
                  )}
                </div>
                {Object.keys(errors).some((k) => k.startsWith(`shifts.${i}`)) && <p className="mt-1.5 text-sm font-medium text-red">{tx("وقت النهاية يجب أن يكون بعد البداية وبدون تداخل", "The end must come after the start, with no overlap")}</p>}
              </div>
            ))}
            {v.shifts.length < 3 && (
              <Button size="sm" look="soft" className="self-start" onClick={() => set({ shifts: [...v.shifts, ["", ""]] })}>
                <Plus className="size-4" aria-hidden />
                {tx("فترة أخرى", "Another period")}
              </Button>
            )}
          </div>
          <Field label={tx("مدة الموعد", "Booking length")} className="max-w-40">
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
        </div>
      </Block>

      <Block title={tx("الأسعار بالريال", "Fees in SAR")}>
        <div className="grid gap-4 sm:grid-cols-3">
          {FEES.map((k) => (
            <Field key={k} label={feeLabels[k]} error={fieldText(errors[k], tx)}>
              {(p) => <input {...p} dir="ltr" inputMode="decimal" className="field text-center" value={v[k]} onChange={(e) => set({ [k]: e.target.value })} />}
            </Field>
          ))}
        </div>
        <label className="mt-5 flex cursor-pointer items-start gap-3">
          <input type="checkbox" className="mt-1 size-5" checked={v.vatEnabled} onChange={(e) => set({ vatEnabled: e.target.checked })} />
          <span>
            <span className="font-medium">{tx("العيادة مسجلة في ضريبة القيمة المضافة", "The clinic is registered for VAT")}</span>
            <span className="block text-sm text-ink-3">{tx("تُضاف 15% على غير السعودي، وتتحملها الدولة عن المواطن.", "15% is added for non-Saudis. The state bears it for citizens.")}</span>
          </span>
        </label>
      </Block>
      {changed && (
        <div className="sticky bottom-19 z-10 flex items-center justify-between gap-3 rounded-carton bg-carton px-5 py-3 shadow-lift lg:bottom-4 sm:px-7">
          <p className="text-ink-2">{tx("عندك تعديلات لم تُحفظ", "You have unsaved changes")}</p>
          <Button look="main" type="submit" busy={save.isPending}>
            {tx("حفظ الإعدادات", "Save settings")}
          </Button>
        </div>
      )}
    </form>
  );
}

function Staff() {
  const { tx } = useLang();
  const staff = useStaff();
  const [adding, setAdding] = useState(false);
  return (
    <Block
      title={tx("العاملون", "Staff")}
      action={
        <Button size="sm" look="soft" onClick={() => setAdding(true)}>
          <Plus className="size-4" aria-hidden />
          {tx("موظف استقبال", "Receptionist")}
        </Button>
      }
    >
      {!staff.data ? <Loading rows={2} /> : <ul>{staff.data.map((s) => <StaffRow key={s.id} s={s} />)}</ul>}
      {adding && <AddStaff onClose={() => setAdding(false)} />}
    </Block>
  );
}

function StaffRow({ s }: { s: StaffMember }) {
  const { tx, name } = useLang();
  const f = useFormat();
  const { clinic } = useSession();
  const { fail } = useToast();
  const toggle = useChange(() => send("POST", `/staff/${s.id}/active`, { active: !s.isActive }));
  return (
    <li className="flex items-center justify-between gap-3 border-t border-line py-3 first:border-t-0">
      <span className={cx("min-w-0", !s.isActive && "text-ink-3")}>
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
    <Block title={tx("آخر ما حدث", "Latest activity")}>
      {!events.data ? (
        <Loading rows={3} />
      ) : events.data.length === 0 ? (
        <p className="text-ink-2">{tx("لم يحدث شيء بعد.", "Nothing yet.")}</p>
      ) : (
        <ol className="max-h-96 overflow-y-auto">
          {events.data.map((e) => (
            <li key={e.id} className="border-t border-line py-2.5 first:border-t-0">
              <p>
                {tx(...(ACTION[e.action] ?? [e.action, e.action]))}
                {e.subject && <span className="text-ink-2">: {e.subject}</span>}
              </p>
              <p className="text-sm text-ink-3">
                {lang === "ar" ? e.byAr : e.byEn || e.byAr}{f.sep}{f.date(e.createdAt)} {f.time(e.createdAt)}
              </p>
            </li>
          ))}
        </ol>
      )}
    </Block>
  );
}

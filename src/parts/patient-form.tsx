import { Plus, X } from "lucide-react";
import { type FormEvent, useState } from "react";
import { ALLERGY_CLASS_IDS, ALLERGY_CLASSES, type AllergyClass } from "../../shared/drugs.js";
import { fieldErrors, newPatientInput, patientInput } from "../../shared/schemas.js";
import { displayPhone } from "../../shared/text.js";
import type { PatientBrief, PatientFile } from "../../shared/types.js";
import { ApiProblem, send, useChange } from "../lib/api.js";
import { fieldText, problemText } from "../lib/errors.js";
import { useLang } from "../lib/lang.js";
import { Button, Choice, Dialog, Field } from "../ui/kit.js";
import { useToast } from "../ui/toast.js";

type AllergyDraft = { substance: string; cls: string | null; reaction: string };

export function AllergyFields({ value, onChange }: { value: AllergyDraft; onChange: (v: AllergyDraft) => void }) {
  const { tx, lang } = useLang();
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <Field label={tx("المادة", "Substance")}>
        {(p) => (
          <select
            {...p}
            className="field"
            value={value.cls ?? (value.substance ? "other" : "")}
            onChange={(e) => {
              const cls = e.target.value as AllergyClass | "other" | "";
              onChange({ ...value, cls: cls === "other" || cls === "" ? null : cls, substance: cls === "" ? "" : cls === "other" ? " " : ALLERGY_CLASSES[cls].ar });
            }}
          >
            <option value="">{tx("اختر", "Choose")}</option>
            {ALLERGY_CLASS_IDS.map((id) => (
              <option key={id} value={id}>
                {ALLERGY_CLASSES[id][lang]}
              </option>
            ))}
            <option value="other">{tx("شيء آخر", "Something else")}</option>
          </select>
        )}
      </Field>
      {value.substance && value.cls === null && (
        <Field label={tx("اسم المادة", "Its name")}>{(p) => <input {...p} className="field" autoFocus value={value.substance.trimStart()} onChange={(e) => onChange({ ...value, substance: e.target.value || " " })} />}</Field>
      )}
      <Field label={tx("ماذا حصل؟ (اختياري)", "What happened? (optional)")} className={value.substance && value.cls === null ? "sm:col-span-2" : ""}>
        {(p) => <input {...p} className="field" value={value.reaction} onChange={(e) => onChange({ ...value, reaction: e.target.value })} placeholder={tx("مثال: طفح جلدي", "For example: skin rash")} />}
      </Field>
    </div>
  );
}

/** Registers a new patient, or edits one when `file` is given. */
export function PatientDialog({
  file,
  typed = "",
  canSeeMedical,
  onClose,
  onSaved
}: {
  file?: PatientFile["patient"];
  typed?: string;
  canSeeMedical: boolean;
  onClose: () => void;
  onSaved?: (p: PatientBrief) => void;
}) {
  const { tx, name } = useLang();
  const { say } = useToast();
  const typedPhone = /^[\d٠-٩+\s]+$/.test(typed);
  const [v, setV] = useState({
    nameAr: file?.nameAr ?? (typedPhone ? "" : typed),
    nameEn: file?.nameEn ?? "",
    phone: file ? displayPhone(file.phone).replaceAll(" ", "") : typedPhone ? typed : "",
    gender: (file?.gender ?? null) as "m" | "f" | null,
    birthDate: file?.birthDate ?? "",
    isCitizen: file?.isCitizen ?? true,
    conditions: file?.conditions.join("، ") ?? "",
    note: file?.note ?? ""
  });
  const [allergies, setAllergies] = useState<AllergyDraft[]>([]);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const set = <K extends keyof typeof v>(key: K, value: (typeof v)[K]) => {
    setV((old) => ({ ...old, [key]: value }));
    if (errors[key]) setErrors(({ [key]: _gone, ...rest }) => rest);
  };
  const save = useChange(
    (body: unknown): Promise<unknown> => (file ? send("PUT", `/patients/${file.id}`, body) : send<PatientBrief>("POST", "/patients", body)),
    (out) => {
      say(file ? tx("حُفظ الملف", "File saved") : tx("سُجّل المريض", "Patient registered"));
      if (!file) onSaved?.(out as PatientBrief);
      onClose();
    }
  );

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const body = {
      ...v,
      conditions: v.conditions.split(/[,،\n]/).map((c) => c.trim()).filter(Boolean),
      ...(file ? {} : { allergies: allergies.filter((a) => a.substance.trim()) })
    };
    const checked = (file ? patientInput : newPatientInput).safeParse(body);
    if (!checked.success) {
      setErrors(fieldErrors(checked.error));
      return;
    }
    save.mutate(body, { onError: (error) => setErrors(error instanceof ApiProblem ? error.fields : {}) });
  };

  const err = (key: string) => fieldText(errors[key], tx);
  const problem = save.error;
  const same = problem instanceof ApiProblem && problem.code === "patient_exists" ? (problem.data as PatientBrief | undefined) : undefined;

  return (
    <Dialog
      title={file ? tx("تعديل بيانات المريض", "Edit patient details") : tx("مريض جديد", "New patient")}
      onClose={onClose}
      footer={
        <>
          <Button look="quiet" onClick={onClose}>
            {tx("تراجع", "Cancel")}
          </Button>
          <Button look="main" type="submit" form="patient-form" busy={save.isPending}>
            {file ? tx("حفظ التعديل", "Save changes") : tx("تسجيل المريض", "Register patient")}
          </Button>
        </>
      }
    >
      <form id="patient-form" noValidate onSubmit={submit} className="flex flex-col gap-4">
        {problem && Object.keys(errors).length === 0 && (
          <div role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-field bg-red-soft px-4 py-3 font-medium text-red">
            {problemText(problem, tx)}
            {same && onSaved && (
              <Button
                size="sm"
                onClick={() => {
                  onSaved(same);
                  onClose();
                }}
              >
                {tx("استخدم ملف", "Use file of")} {name(same)}
              </Button>
            )}
          </div>
        )}
        <Field label={tx("الاسم بالعربية", "Name in Arabic")} error={err("nameAr")}>
          {(p) => <input {...p} className="field" dir="rtl" autoFocus={!file} autoComplete="off" value={v.nameAr} onChange={(e) => set("nameAr", e.target.value)} />}
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label={tx("الجوال", "Mobile")} error={err("phone")}>
            {(p) => <input {...p} className="field" dir="ltr" inputMode="tel" autoComplete="off" placeholder="05x xxx xxxx" value={v.phone} onChange={(e) => set("phone", e.target.value)} />}
          </Field>
          <Field label={tx("تاريخ الميلاد", "Date of birth")} error={err("birthDate")}>
            {(p) => <input {...p} type="date" className="field" max={new Date().toISOString().slice(0, 10)} min="1900-01-01" value={v.birthDate} onChange={(e) => set("birthDate", e.target.value)} />}
          </Field>
          <Choice label={tx("الجنس", "Sex")} value={v.gender} error={err("gender")} onChange={(g) => set("gender", g)} options={[{ value: "m", label: tx("ذكر", "Male") }, { value: "f", label: tx("أنثى", "Female") }]} />
          <Choice
            label={tx("الجنسية", "Nationality")}
            value={v.isCitizen ? "sa" : "other"}
            onChange={(c) => set("isCitizen", c === "sa")}
            options={[{ value: "sa", label: tx("سعودي", "Saudi") }, { value: "other", label: tx("غير سعودي", "Other") }]}
          />
        </div>
        <Field label={tx("الاسم بالإنجليزية (اختياري)", "Name in English (optional)")} error={err("nameEn")}>
          {(p) => <input {...p} className="field" dir="ltr" autoComplete="off" value={v.nameEn} onChange={(e) => set("nameEn", e.target.value)} />}
        </Field>
        {!file && (
          <div className="flex flex-col gap-3">
            {allergies.map((a, i) => (
              <div key={i} className="relative rounded-field border border-line bg-ground/60 p-4 pe-12">
                <AllergyFields value={a} onChange={(next) => setAllergies((old) => old.map((x, j) => (j === i ? next : x)))} />
                <button type="button" className="absolute end-1.5 top-1.5 grid size-9 place-items-center rounded-full text-ink-2 hover:bg-ink/8" aria-label={tx("حذف الحساسية", "Remove allergy")} onClick={() => setAllergies((old) => old.filter((_, j) => j !== i))}>
                  <X className="size-4.5" aria-hidden />
                </button>
              </div>
            ))}
            <Button look="danger-line" size="sm" className="self-start" onClick={() => setAllergies((old) => [...old, { substance: "", cls: null, reaction: "" }])}>
              <Plus className="size-4" aria-hidden />
              {tx("إضافة حساسية من دواء", "Add a medicine allergy")}
            </Button>
          </div>
        )}
        {canSeeMedical && (
          <Field label={tx("أمراض مزمنة (افصل بينها بفاصلة)", "Long-term conditions (separate with commas)")} error={err("conditions")}>
            {(p) => <input {...p} className="field" value={v.conditions} onChange={(e) => set("conditions", e.target.value)} />}
          </Field>
        )}
        <Field label={tx("ملاحظة للاستقبال (اختياري)", "Note for the desk (optional)")} error={err("note")}>
          {(p) => <input {...p} className="field" value={v.note} onChange={(e) => set("note", e.target.value)} placeholder={tx("مثال: يفضّل المواعيد المسائية", "For example: prefers evenings")} />}
        </Field>
      </form>
    </Dialog>
  );
}

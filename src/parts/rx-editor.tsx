import { CircleAlert, Copy, Pill, Plus, Trash2 } from "lucide-react";
import { useId, useMemo, useRef, useState } from "react";
import { checkPrescription, type Drug, findDrug, searchDrugs } from "../../shared/drugs.js";
import type { Allergy, RxItem } from "../../shared/types.js";
import { useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { Button, cx, Field } from "../ui/kit.js";

export type RxDraft = { items: RxItem[]; advice: string; overrideReason: string };
export const emptyItem = (): RxItem => ({ drug: "", form: "", dose: "", times: "", days: "", note: "" });
export const writtenItems = (rx: RxDraft) => ({ ...rx, items: rx.items.filter((i) => i.drug.trim()) });
export const isBlocked = (rx: RxDraft, allergies: Allergy[]) => !rx.overrideReason.trim() && checkPrescription(rx.items, allergies).some((a) => a.level === "stop");

/** On a wide screen every medicine is one line under shared headings. */
const COLS = "@4xl:grid-cols-[minmax(0,1.7fr)_minmax(0,1.15fr)_minmax(0,0.95fr)_minmax(0,1.1fr)_minmax(0,0.85fr)_minmax(0,1.35fr)_2.75rem]";

export function RxEditor({ value, allergies, onChange, last }: { value: RxDraft; allergies: Allergy[]; onChange: (v: RxDraft) => void; last?: RxItem[] }) {
  const { tx } = useLang();
  const f = useFormat();
  const named = (id: string, fallback: string) => {
    const known = allergies.find((a) => a.id === id);
    return known ? f.allergy(known) : fallback;
  };
  const alerts = useMemo(() => checkPrescription(value.items, allergies), [value.items, allergies]);
  const stops = alerts.filter((a) => a.level === "stop");
  const lists = useId();
  const set = (i: number, part: Partial<RxItem>) => onChange({ ...value, items: value.items.map((x, j) => (j === i ? { ...x, ...part } : x)) });
  const times = [tx("مرة يوميًا", "Once a day"), tx("مرتين يوميًا", "Twice a day"), tx("3 مرات يوميًا", "3 times a day"), tx("كل 8 ساعات", "Every 8 hours"), tx("قبل النوم", "At bedtime"), tx("عند اللزوم", "When needed")];
  const days = [tx("3 أيام", "3 days"), tx("5 أيام", "5 days"), tx("7 أيام", "7 days"), tx("10 أيام", "10 days"), tx("شهر", "1 month"), tx("مستمر", "Ongoing")];
  const canRepeat = last && last.length > 0 && value.items.every((i) => !i.drug.trim());

  return (
    <div className="@container flex flex-col gap-4">
      <datalist id={`${lists}-times`}>{times.map((t) => <option key={t} value={t} />)}</datalist>
      <datalist id={`${lists}-days`}>{days.map((t) => <option key={t} value={t} />)}</datalist>

      {value.items.length === 0 && (
        <div className="flex items-center gap-3 rounded-card border border-dashed border-line-2 px-5 py-6 text-ink-2">
          <Pill className="size-5 text-ink-3" aria-hidden />
          {tx("لا يوجد دواء في الوصفة بعد.", "No medicine in the prescription yet.")}
        </div>
      )}

      {value.items.length > 0 && (
        <div className="flex flex-col gap-3 @4xl:gap-2">
          {value.items.map((item, i) => {
            const mine = alerts.filter((a) => a.item === i);
            const stop = mine.find((a) => a.level === "stop");
            const under = cx(i > 0 && "@4xl:sr-only");
            return (
              <div key={i} className={cx("rounded-card border p-3.5 @4xl:p-0", stop ? "border-red @4xl:p-3" : "border-line @4xl:border-transparent")}>
                <div className={cx("grid grid-cols-6 items-end gap-x-2.5 gap-y-3", COLS)}>
                  <DrugInput value={item.drug} labelClass={under} onChange={(drug) => set(i, { drug })} onPick={(d) => set(i, { drug: d.en, form: d.forms[0] ?? "" })} autoFocus={!item.drug && value.items.length > 1} />
                  <Field label={tx("التركيز والشكل", "Strength")} labelClass={under} className="col-span-6 @md:col-span-3 @4xl:col-span-1">
                    {(p) => (
                      <>
                        <input {...p} className="field" dir={item.form ? "auto" : undefined} list={`${lists}-form-${i}`} value={item.form} onChange={(e) => set(i, { form: e.target.value })} />
                        <datalist id={`${lists}-form-${i}`}>{findDrug(item.drug)?.forms.map((x) => <option key={x} value={x} />)}</datalist>
                      </>
                    )}
                  </Field>
                  <Field label={tx("الجرعة", "Dose")} labelClass={under} className="col-span-3 @md:col-span-2 @4xl:col-span-1">{(p) => <input {...p} className="field" value={item.dose} onChange={(e) => set(i, { dose: e.target.value })} />}</Field>
                  <Field label={tx("كم مرة", "How often")} labelClass={under} className="col-span-3 @md:col-span-2 @4xl:col-span-1">{(p) => <input {...p} className="field" list={`${lists}-times`} value={item.times} onChange={(e) => set(i, { times: e.target.value })} />}</Field>
                  <Field label={tx("المدة", "For")} labelClass={under} className="col-span-6 @md:col-span-2 @4xl:col-span-1">{(p) => <input {...p} className="field" list={`${lists}-days`} value={item.days} onChange={(e) => set(i, { days: e.target.value })} />}</Field>
                  <Field label={tx("تعليمات (اختياري)", "Instructions (optional)")} labelClass={under} className="col-span-5 @4xl:col-span-1">
                    {(p) => <input {...p} className="field" value={item.note} onChange={(e) => set(i, { note: e.target.value })} placeholder={tx("مثال: بعد الأكل", "For example: after food")} />}
                  </Field>
                  <Button look="quiet" size="icon" className="ms-auto hover:!text-red-ink" aria-label={tx(`حذف ${item.drug || "الدواء"}`, `Remove ${item.drug || "medicine"}`)} onClick={() => onChange({ ...value, items: value.items.filter((_, j) => j !== i) })}>
                    <Trash2 className="size-4.5" aria-hidden />
                  </Button>
                </div>
                {mine.map((a, n) => (
                  <p key={n} role={a.level === "stop" ? "alert" : undefined} className={cx("mt-3 flex items-start gap-2 rounded-field px-3 py-2 text-sm font-medium", a.level === "stop" ? "bg-red text-white" : a.level === "caution" ? "bg-wait-soft text-wait-ink" : "bg-mute text-ink-2")}>
                    <CircleAlert className="mt-0.5 size-4 shrink-0" aria-hidden />
                    {a.rule === "allergy"
                      ? tx(`عند المريض حساسية من ${a.substance}، وهذا الدواء منها.`, `This patient is allergic to ${named(a.allergyId, a.substance)}, and this medicine belongs to it.`)
                      : a.rule === "related"
                        ? tx(`عند المريض حساسية من ${a.substance}، وقد يتفاعل مع هذا الدواء أحيانًا.`, `This patient is allergic to ${named(a.allergyId, a.substance)}, which sometimes reacts with this medicine too.`)
                        : a.rule === "repeat"
                          ? tx(`نفس المادة الفعالة موجودة في الدواء رقم ${a.other + 1}.`, `The same ingredient is already in medicine ${a.other + 1}.`)
                          : tx("هذا الدواء ليس في قائمتنا، فلم نفحصه مع الحساسية.", "This medicine is not on our list, so it was not checked against the allergies.")}
                  </p>
                ))}
              </div>
            );
          })}
        </div>
      )}

      <div className="flex flex-wrap gap-2.5">
        <Button look="soft" onClick={() => onChange({ ...value, items: [...value.items, emptyItem()] })}>
          <Plus className="size-4.5" aria-hidden />
          {value.items.length ? tx("دواء آخر", "Another medicine") : tx("إضافة دواء", "Add a medicine")}
        </Button>
        {canRepeat && (
          <Button onClick={() => onChange({ ...value, items: last.map((i) => ({ ...i })) })}>
            <Copy className="size-4" aria-hidden />
            {tx("كرر الوصفة السابقة", "Repeat the last prescription")}
          </Button>
        )}
      </div>

      {stops.length > 0 && (
        <Field label={tx("سبب الصرف رغم الحساسية (مطلوب للتوقيع)", "Reason for prescribing despite the allergy (needed to sign)")}>
          {(p) => <input {...p} className="field" value={value.overrideReason} onChange={(e) => onChange({ ...value, overrideReason: e.target.value })} />}
        </Field>
      )}
      {value.items.length > 0 && (
        <Field label={tx("نصيحة تُطبع في آخر الوصفة (اختياري)", "Advice printed under the prescription (optional)")}>
          {(p) => <input {...p} className="field" value={value.advice} onChange={(e) => onChange({ ...value, advice: e.target.value })} />}
        </Field>
      )}
    </div>
  );
}

function DrugInput({ value, onChange, onPick, autoFocus, labelClass }: { value: string; onChange: (v: string) => void; onPick: (d: Drug) => void; autoFocus?: boolean; labelClass?: string }) {
  const { tx, lang } = useLang();
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const list = useId();
  const picked = useRef(false);
  const found = open ? searchDrugs(value) : [];
  const choose = (d: Drug) => {
    picked.current = true;
    onPick(d);
    setOpen(false);
  };
  return (
    <Field label={tx("الدواء", "Medicine")} labelClass={labelClass} className="relative col-span-6 @md:col-span-3 @4xl:col-span-1">
      {(p) => (
        <>
          <input
            {...p}
            className="field font-medium"
            autoFocus={autoFocus}
            autoComplete="off"
            role="combobox"
            aria-expanded={found.length > 0}
            aria-controls={list}
            aria-autocomplete="list"
            aria-activedescendant={found[active] ? `${list}-${active}` : undefined}
            value={value}
            placeholder={tx("بنادول، Augmentin", "Panadol, Augmentin")}
            onChange={(e) => {
              onChange(e.target.value);
              setOpen(true);
              setActive(0);
            }}
            onBlur={() => setOpen(false)}
            onKeyDown={(e) => {
              if (found.length === 0) return;
              if (e.key === "ArrowDown" || e.key === "ArrowUp") {
                e.preventDefault();
                setActive((n) => (n + (e.key === "ArrowDown" ? 1 : found.length - 1)) % found.length);
              } else if (e.key === "Enter" && found[active]) {
                e.preventDefault();
                choose(found[active]);
              } else if (e.key === "Escape") {
                e.stopPropagation();
                setOpen(false);
              }
            }}
          />
          {found.length > 0 && (
            <ul id={list} role="listbox" aria-label={tx("الأدوية", "Medicines")} className="absolute start-0 top-full z-20 mt-1.5 max-h-72 w-max max-w-[min(26rem,75vw)] min-w-full overflow-y-auto rounded-card border border-line bg-card p-1.5 shadow-lift">
              {found.map((d, i) => (
                <li
                  key={d.id}
                  id={`${list}-${i}`}
                  role="option"
                  aria-selected={i === active}
                  onPointerDown={(e) => {
                    e.preventDefault();
                    choose(d);
                  }}
                  onPointerMove={() => setActive(i)}
                  className={cx("cursor-pointer rounded-field px-3 py-2", i === active && "bg-brand-soft")}
                >
                  <bdi className="font-medium">{d.en}</bdi> {lang === "ar" && <span className="text-sm text-ink-2">{d.ar}</span>}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </Field>
  );
}

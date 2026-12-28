import { Plus, Trash2 } from "lucide-react";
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

  return (
    <div className="flex flex-col gap-3">
      <datalist id={`${lists}-times`}>{times.map((t) => <option key={t} value={t} />)}</datalist>
      <datalist id={`${lists}-days`}>{days.map((t) => <option key={t} value={t} />)}</datalist>

      {value.items.map((item, i) => {
        const mine = alerts.filter((a) => a.item === i);
        const stop = mine.find((a) => a.level === "stop");
        return (
          <div key={i} className={cx("@container rounded-carton border p-3 sm:p-4", stop ? "border-red" : "border-line")}>
            <div className="grid grid-cols-6 items-end gap-3 @3xl:grid-cols-[minmax(0,2fr)_minmax(0,1.3fr)_minmax(0,1fr)_minmax(0,1.2fr)_minmax(0,0.9fr)]">
              <DrugInput value={item.drug} onChange={(drug) => set(i, { drug })} onPick={(d) => set(i, { drug: d.en, form: d.forms[0] ?? "" })} autoFocus={!item.drug && value.items.length > 1} />
              <Field label={tx("التركيز والشكل", "Strength")} className="col-span-6 @md:col-span-3 @3xl:col-span-1">
                {(p) => (
                  <>
                    <input {...p} className="field" dir={item.form ? "auto" : undefined} list={`${lists}-form-${i}`} value={item.form} onChange={(e) => set(i, { form: e.target.value })} />
                    <datalist id={`${lists}-form-${i}`}>{findDrug(item.drug)?.forms.map((x) => <option key={x} value={x} />)}</datalist>
                  </>
                )}
              </Field>
              <Field label={tx("الجرعة", "Dose")} className="col-span-3 @md:col-span-2 @3xl:col-span-1">{(p) => <input {...p} className="field" value={item.dose} onChange={(e) => set(i, { dose: e.target.value })} />}</Field>
              <Field label={tx("كم مرة", "How often")} className="col-span-3 @md:col-span-2 @3xl:col-span-1">{(p) => <input {...p} className="field" list={`${lists}-times`} value={item.times} onChange={(e) => set(i, { times: e.target.value })} />}</Field>
              <Field label={tx("المدة", "For")} className="col-span-6 @md:col-span-2 @3xl:col-span-1">{(p) => <input {...p} className="field" list={`${lists}-days`} value={item.days} onChange={(e) => set(i, { days: e.target.value })} />}</Field>
              <div className="col-span-6 flex items-end gap-2 @3xl:col-span-5">
                <Field label={tx("تعليمات (اختياري)", "Instructions (optional)")} className="min-w-0 flex-1">
                  {(p) => <input {...p} className="field" value={item.note} onChange={(e) => set(i, { note: e.target.value })} placeholder={tx("مثال: بعد الأكل", "For example: after food")} />}
                </Field>
                <Button look="quiet" size="icon" aria-label={tx(`حذف ${item.drug || "الدواء"}`, `Remove ${item.drug || "medicine"}`)} onClick={() => onChange({ ...value, items: value.items.filter((_, j) => j !== i) })}>
                  <Trash2 className="size-4.5" aria-hidden />
                </Button>
              </div>
            </div>
            {mine.map((a, n) => (
              <p key={n} role={a.level === "stop" ? "alert" : undefined} className={cx("mt-3 rounded-[3px] px-3 py-2 font-medium", a.level === "stop" ? "bg-red text-white" : a.level === "caution" ? "bg-wait text-ink" : "bg-ground text-ink-2")}>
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

      <div className="flex flex-wrap gap-2">
        <Button look="soft" onClick={() => onChange({ ...value, items: [...value.items, emptyItem()] })}>
          <Plus className="size-4.5" aria-hidden />
          {value.items.length ? tx("دواء آخر", "Another medicine") : tx("إضافة دواء", "Add a medicine")}
        </Button>
        {last && last.length > 0 && value.items.every((i) => !i.drug.trim()) && (
          <Button onClick={() => onChange({ ...value, items: last.map((i) => ({ ...i })) })}>{tx("كرر الوصفة السابقة", "Repeat the last prescription")}</Button>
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

function DrugInput({ value, onChange, onPick, autoFocus }: { value: string; onChange: (v: string) => void; onPick: (d: Drug) => void; autoFocus?: boolean }) {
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
    <Field label={tx("الدواء", "Medicine")} className="relative col-span-6 @md:col-span-3 @3xl:col-span-1">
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
            <ul id={list} role="listbox" className="absolute start-0 top-full z-20 mt-1 max-h-72 w-max max-w-[min(26rem,75vw)] min-w-full overflow-y-auto rounded-field border border-line-2 bg-carton py-1 shadow-lift">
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
                  className={cx("cursor-pointer px-3 py-2", i === active && "bg-green-soft")}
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

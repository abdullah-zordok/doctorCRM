import { Check, CloudOff, LoaderCircle, Printer, Sparkles } from "lucide-react";
import { type FormEvent, type ReactNode, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { dayOf } from "../../shared/time.js";
import type { Prescription, Visit, VisitPage as Page, Vitals } from "../../shared/types.js";
import { ApiProblem, queryClient, send, useChange, useToday, useVisit } from "../lib/api.js";
import { type SaveState, useAutosave } from "../lib/autosave.js";
import { problemText } from "../lib/errors.js";
import { arCount, TYPE, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { FollowUpButton, useStartVisit } from "../parts/appointment.js";
import { BookingDialog, type BookingStart } from "../parts/booking.js";
import { emptyItem, isBlocked, type RxDraft, RxEditor, writtenItems } from "../parts/rx-editor.js";
import { RxLine } from "../parts/rx-line.js";
import { AllergyTag, Button, buttonClass, cx, Dialog, Field, FileBlock, Loading } from "../ui/kit.js";
import { useToast } from "../ui/toast.js";
import { VisitCard } from "./patient.js";

export default function VisitPage() {
  const { id = "" } = useParams();
  const { tx } = useLang();
  const visit = useVisit(id);
  if (visit.isError && !visit.data) return <p className="rounded-carton bg-carton p-6 text-red">{problemText(visit.error, tx)}</p>;
  if (!visit.data) {
    return (
      <div className="rounded-carton bg-carton">
        <Loading rows={9} />
      </div>
    );
  }
  const { visit: v } = visit.data;
  return v.signedAt ? <Signed key={`${id}-signed`} page={visit.data} /> : <Editor key={id} page={visit.data} onReload={() => visit.refetch()} />;
}

function PatientHead({ page, children }: { page: Page; children?: ReactNode }) {
  const { tx, name } = useLang();
  const f = useFormat();
  const { patient: p, visit: v } = page;
  return (
    <header className="overflow-hidden rounded-carton bg-carton">
      {!v.signedAt && <p className="bg-now px-5 py-2 font-semibold sm:px-7">{tx("عندك الآن", "With you now")}</p>}
      <div className="flex flex-wrap items-start justify-between gap-4 p-5 sm:px-7">
        <div className="flex flex-col items-start gap-2.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <h1 className="text-3xl leading-tight font-semibold">
              <Link to={`/patients/${p.id}`} className="hover:underline hover:decoration-line-2 hover:underline-offset-8">
                {name(p)}
              </Link>
            </h1>
            <FileBlock no={p.fileNo} className="!px-2 !py-1 !text-base" />
          </div>
          <p className="text-ink-2">
            {f.gender(p.gender)}{f.sep}{f.age(p.birthDate)}{f.sep}{f.pair(TYPE[v.type])}
            {p.conditions.length > 0 && `${f.sep}${p.conditions.join(f.sep)}`}
          </p>
          {p.allergies.length > 0 ? <AllergyTag allergies={p.allergies} full /> : <p className="text-sm text-ink-3">{tx("لا توجد حساسية مسجلة", "No allergies recorded")}</p>}
        </div>
        {children}
      </div>
    </header>
  );
}

const TEXTS = ["complaint", "findings", "diagnosis", "plan"] as const;
type Notes = Pick<Visit, (typeof TEXTS)[number] | "followUpDays"> & Vitals;
const VITALS: { key: keyof Vitals; ar: string; en: string; unit: string; min: number; max: number }[] = [
  { key: "bpSys", ar: "الضغط العالي", en: "Systolic", unit: "mmHg", min: 40, max: 300 },
  { key: "bpDia", ar: "الضغط المنخفض", en: "Diastolic", unit: "mmHg", min: 20, max: 200 },
  { key: "pulse", ar: "النبض", en: "Pulse", unit: "bpm", min: 20, max: 250 },
  { key: "temp", ar: "الحرارة", en: "Temperature", unit: "°C", min: 30, max: 45 },
  { key: "spo2", ar: "الأكسجين", en: "Oxygen", unit: "%", min: 50, max: 100 },
  { key: "weight", ar: "الوزن", en: "Weight", unit: "kg", min: 1, max: 400 }
];
const notesOf = (v: Visit): Notes => ({
  complaint: v.complaint, findings: v.findings, diagnosis: v.diagnosis, plan: v.plan, followUpDays: v.followUpDays,
  bpSys: v.bpSys, bpDia: v.bpDia, pulse: v.pulse, temp: v.temp, spo2: v.spo2, weight: v.weight
});

function Editor({ page, onReload }: { page: Page; onReload: () => Promise<unknown> }) {
  const { tx } = useLang();
  const { say, fail } = useToast();
  const go = useNavigate();
  const { assistant } = useSession();
  const { visit, patient, history } = page;
  const [notes, setNotes] = useState<Notes>(() => notesOf(visit));
  const [rx, setRx] = useState<RxDraft>(() => {
    const draft = visit.prescriptions.find((r) => !r.issuedAt);
    return draft ? { items: draft.items, advice: draft.advice, overrideReason: draft.overrideReason } : { items: [], advice: "", overrideReason: "" };
  });
  const [signing, setSigning] = useState(false);
  const [missing, setMissing] = useState(false);

  // Each save must send the number the last one returned.
  const version = useRef(visit.version);
  const saveNotes = useAutosave(async (value: Notes) => {
    const out = await send<{ version: number }>("PATCH", `/visits/${visit.id}`, { version: version.current, ...value });
    version.current = out.version;
  });
  const saveRx = useAutosave((value: RxDraft) => send("PUT", `/visits/${visit.id}/draft-rx`, writtenItems(value)).then(() => undefined));

  const edit = (part: Partial<Notes>) => {
    const next = { ...notes, ...part };
    setNotes(next);
    if (part.diagnosis) setMissing(false);
    // A half-typed number stays on screen and is not sent until it makes sense.
    if (VITALS.every((v) => next[v.key] === null || (next[v.key]! >= v.min && next[v.key]! <= v.max))) saveNotes.queue(next);
  };
  const editRx = (next: RxDraft) => {
    setRx(next);
    saveRx.queue(next);
  };

  const blocked = isBlocked(rx, patient.allergies);
  const lastRx = history.flatMap((v) => v.prescriptions).find((r) => r.issuedAt && !r.voidedAt)?.items;
  const states = [saveNotes.state, saveRx.state];
  const state: SaveState = (["conflict", "failed", "saving", "waiting"] as const).find((s) => states.includes(s)) ?? "saved";
  const empty = !notes.findings.trim() && !notes.diagnosis.trim() && !notes.plan.trim() && !rx.items.some((i) => i.drug.trim());

  const askSign = async () => {
    if (!notes.diagnosis.trim()) {
      setMissing(true);
      document.getElementById("diagnosis")?.focus();
      return;
    }
    try {
      await Promise.all([saveNotes.flush(), saveRx.flush()]);
      setSigning(true);
    } catch (error) {
      fail(error);
    }
  };
  const sign = useChange(
    () => send("POST", `/visits/${visit.id}/sign`, { version: version.current }),
    () => {
      setSigning(false);
      say(tx("وُقّعت الزيارة", "Visit signed"));
      void queryClient.invalidateQueries({ queryKey: ["visit"] });
      window.scrollTo({ top: 0 });
    }
  );
  const undo = useChange(
    () => send("POST", `/visits/${visit.id}/undo`),
    () => {
      queryClient.removeQueries({ queryKey: ["visit", visit.id] });
      void go("/");
    }
  );

  return (
    <div className="flex flex-col gap-5">
      <PatientHead page={page} />
      {state === "conflict" && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-carton bg-red px-5 py-3 font-medium text-white">
          {tx("الزيارة تغيّرت في نافذة أخرى. ما كتبته هنا بعد ذلك لم يُحفظ.", "This visit changed in another window. What you wrote here after that was not saved.")}
          <Button size="sm" onClick={() => void onReload().then(() => window.location.reload())}>
            {tx("حمّل آخر نسخة", "Load the latest")}
          </Button>
        </div>
      )}

      <div className="grid items-start gap-5 xl:grid-cols-[minmax(0,1fr)_21rem]">
        <div className="flex flex-col gap-5">
          <section className="flex flex-col gap-5 rounded-carton bg-carton p-5 sm:p-7">
            {assistant && <Tidy onFill={(out) => edit(Object.fromEntries(TEXTS.filter((k) => out[k]).map((k) => [k, notes[k].trim() ? `${notes[k].trim()}\n${out[k]}` : out[k]])))} />}
            <Field label={tx("شكوى المريض", "Complaint")}>{(p) => <textarea {...p} rows={2} className="field" value={notes.complaint} onChange={(e) => edit({ complaint: e.target.value })} />}</Field>
            <fieldset>
              <legend className="mb-1.5 text-sm font-medium text-ink-2">{tx("القياسات", "Measurements")}</legend>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-6">
                {VITALS.map((v) => (
                  <VitalInput key={v.key} spec={v} value={notes[v.key]} onChange={(n) => edit({ [v.key]: n })} />
                ))}
              </div>
            </fieldset>
            <Field label={tx("الفحص", "Findings")}>{(p) => <textarea {...p} rows={3} className="field" value={notes.findings} onChange={(e) => edit({ findings: e.target.value })} />}</Field>
            <Field label={tx("التشخيص", "Diagnosis")} error={missing ? tx("اكتب التشخيص قبل التوقيع", "Write the diagnosis before signing") : undefined}>
              {(p) => <input {...p} id="diagnosis" aria-label={tx("التشخيص", "Diagnosis")} className="field !min-h-12 !text-lg font-medium" value={notes.diagnosis} onChange={(e) => edit({ diagnosis: e.target.value })} />}
            </Field>
            <Field label={tx("الخطة", "Plan")}>{(p) => <textarea {...p} rows={2} className="field" value={notes.plan} onChange={(e) => edit({ plan: e.target.value })} />}</Field>
          </section>

          <section className="flex flex-col gap-4 rounded-carton bg-carton p-5 sm:p-7">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xl font-semibold">{tx("الوصفة", "Prescription")}</h2>
              <AllergyTag allergies={patient.allergies} />
            </div>
            <RxEditor value={rx} allergies={patient.allergies} onChange={editRx} last={lastRx} />
          </section>

          <section className="rounded-carton bg-carton p-5 sm:p-7">
            <FollowUp value={notes.followUpDays} onChange={(followUpDays) => edit({ followUpDays })} />
          </section>
        </div>

        <aside className="flex flex-col gap-3 xl:sticky xl:top-5">
          <h2 className="font-semibold">{tx("الزيارات السابقة", "Earlier visits")}</h2>
          {history.length === 0 ? (
            <p className="rounded-carton bg-carton px-4 py-4 text-ink-2">{tx("هذه أول زيارة للعيادة.", "First visit to the clinic.")}</p>
          ) : (
            <ol className="flex flex-col gap-2 xl:max-h-[70dvh] xl:overflow-y-auto">
              {history.map((v, i) => (
                <VisitCard key={v.id} visit={v} open={i === 0} />
              ))}
            </ol>
          )}
        </aside>
      </div>

      <div className="sticky bottom-19 z-20 flex flex-wrap items-center justify-between gap-3 rounded-carton bg-carton px-4 py-3 shadow-lift lg:bottom-4 sm:px-6">
        <SaveNote state={state} />
        <div className="flex gap-2">
          {empty && (
            <Button look="quiet" busy={undo.isPending} onClick={() => undo.mutate(undefined, { onError: fail })}>
              {tx("فُتحت بالخطأ", "Opened by mistake")}
            </Button>
          )}
          <Button look="main" disabled={state === "conflict"} onClick={() => void askSign()}>
            {tx("إنهاء الزيارة", "Finish the visit")}
          </Button>
        </div>
      </div>

      {signing && (
        <Dialog
          title={tx("توقيع الزيارة", "Sign the visit")}
          onClose={() => setSigning(false)}
          footer={
            <>
              <Button look="quiet" onClick={() => setSigning(false)}>
                {tx("رجوع للتعديل", "Keep editing")}
              </Button>
              <Button look="main" busy={sign.isPending} disabled={blocked} onClick={() => sign.mutate(undefined, { onError: fail })}>
                {tx("توقيع", "Sign")}
              </Button>
            </>
          }
        >
          <div className="flex flex-col gap-3">
            <p className="text-lg font-semibold">{notes.diagnosis}</p>
            {writtenItems(rx).items.length > 0 ? (
              <ul className="flex flex-col gap-1">
                {writtenItems(rx).items.map((i, n) => (
                  <li key={n}>
                    <RxLine item={i} />
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-ink-2">{tx("بدون وصفة.", "No prescription.")}</p>
            )}
            {blocked && <p className="rounded-[3px] bg-red px-3 py-2 font-medium text-white">{tx("في الوصفة دواء عند المريض حساسية منه. غيّره، أو اكتب سبب صرفه.", "The prescription has a medicine this patient is allergic to. Change it, or write the reason.")}</p>}
            <p className="text-ink-2">{tx("بعد التوقيع لا تُعدّل الزيارة، ويمكن إضافة ملحق تحتها. وينتقل المريض إلى المحاسبة.", "A signed visit is not edited, but you can add a note below it. The patient moves to the desk to pay.")}</p>
          </div>
        </Dialog>
      )}
    </div>
  );
}

function VitalInput({ spec, value, onChange }: { spec: (typeof VITALS)[number]; value: number | null; onChange: (n: number | null) => void }) {
  const { tx } = useLang();
  const [text, setText] = useState(value === null ? "" : String(value));
  const [touched, setTouched] = useState(false);
  const bad = touched && value !== null && (value < spec.min || value > spec.max);
  return (
    <Field label={tx(spec.ar, spec.en)} error={bad ? `${spec.min} - ${spec.max}` : undefined}>
      {(p) => (
        <span className="relative">
          <input
            {...p}
            dir="ltr"
            inputMode="decimal"
            className="field !pe-3 !pl-3 !pr-12"
            value={text}
            onBlur={() => setTouched(true)}
            onChange={(e) => {
              const clean = e.target.value.replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d))).replace(/[٫,]/g, ".").replace(/[^\d.]/g, "");
              setText(clean);
              const n = clean === "" ? null : Number(clean);
              onChange(n === null || Number.isNaN(n) ? null : spec.key === "temp" || spec.key === "weight" ? Math.round(n * 10) / 10 : Math.round(n));
            }}
          />
          <span className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-xs text-ink-3" aria-hidden>
            {spec.unit}
          </span>
        </span>
      )}
    </Field>
  );
}

function FollowUp({ value, onChange }: { value: number | null; onChange: (n: number | null) => void }) {
  const { tx } = useLang();
  const options: [number | null, string][] = [
    [null, tx("لا يحتاج", "Not needed")],
    [3, tx("3 أيام", "3 days")],
    [7, tx("أسبوع", "1 week")],
    [14, tx("أسبوعان", "2 weeks")],
    [30, tx("شهر", "1 month")],
    [90, tx("3 أشهر", "3 months")]
  ];
  return (
    <fieldset>
      <legend className="mb-3 text-xl font-semibold">{tx("المراجعة بعد", "Follow-up in")}</legend>
      <div className="flex flex-wrap gap-1.5">
        {options.map(([n, label]) => (
          <button
            key={label}
            type="button"
            aria-pressed={value === n}
            onClick={() => onChange(n)}
            className={cx("min-h-10.5 rounded-full border px-4 text-sm font-medium transition-colors", value === n ? "border-green bg-green text-white" : "border-line-2 bg-carton text-ink-2 hover:border-ink-3 hover:text-ink")}
          >
            {label}
          </button>
        ))}
      </div>
    </fieldset>
  );
}

function SaveNote({ state }: { state: SaveState }) {
  const { tx } = useLang();
  const bad = state === "failed" || state === "conflict";
  return (
    <p role="status" className={cx("flex items-center gap-2 text-sm", bad ? "font-medium text-red" : "text-ink-2")}>
      {state === "saved" ? <Check className="size-4 text-green" aria-hidden /> : bad ? <CloudOff className="size-4" aria-hidden /> : <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {state === "saved" ? tx("كل شيء محفوظ", "Everything is saved") : bad ? tx("لم يُحفظ بعد. لا تغلق الصفحة.", "Not saved yet. Keep this page open.") : tx("جارٍ الحفظ", "Saving")}
    </p>
  );
}

/** The doctor types freely; the assistant only sorts the words into the boxes. */
function Tidy({ onFill }: { onFill: (out: Record<(typeof TEXTS)[number], string>) => void }) {
  const { tx, lang } = useLang();
  const { fail, say } = useToast();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    try {
      onFill(await send<Record<(typeof TEXTS)[number], string>>("POST", "/assistant/tidy", { text, lang }));
      setText("");
      say(tx("وُزّعت الملاحظات. راجعها.", "Notes sorted. Check them."));
    } catch (error) {
      fail(error instanceof ApiProblem ? error : new ApiProblem(0, "server"));
    } finally {
      setBusy(false);
    }
  };
  return (
    <details className="rounded-carton border border-line bg-ground/60">
      <summary className="flex min-h-12 items-center gap-2 px-4 font-medium text-green-deep">
        <Sparkles className="size-4.5" aria-hidden />
        {tx("اكتب بسرعة، ورِفق يوزّعها على الخانات", "Write quickly, and Rifq sorts it into the boxes")}
      </summary>
      <form onSubmit={(e) => void run(e)} className="flex flex-col items-start gap-3 px-4 pb-4">
        <textarea className="field" rows={3} maxLength={3000} value={text} onChange={(e) => setText(e.target.value)} aria-label={tx("ملاحظات سريعة", "Quick notes")} placeholder={tx("مثال: صداع من يومين مع غثيان، الضغط 130/85، شقيقة، راحة وسوائل", "For example: headache for two days with nausea, BP 130/85, migraine, rest and fluids")} />
        <Button look="soft" type="submit" busy={busy} disabled={!text.trim()}>
          {tx("وزّع الملاحظات", "Sort my notes")}
        </Button>
      </form>
    </details>
  );
}

/* After signing: read, print, correct below, move on. */

function Signed({ page }: { page: Page }) {
  const { tx, lang, name } = useLang();
  const f = useFormat();
  const { visit: v, patient } = page;
  const today = useToday();
  const { start, busyId } = useStartVisit();
  const [open, setOpen] = useState<{ book: BookingStart } | "note" | "rx" | { void: Prescription } | null>(null);
  const isToday = dayOf(v.startedAt) === dayOf(new Date());
  const inside = today.data?.appointments.find((a) => a.status === "in_visit");
  const next = inside ?? today.data?.appointments.filter((a) => a.status === "arrived").sort((a, b) => (a.arrivedAt ?? "").localeCompare(b.arrivedAt ?? ""))[0];
  const issued = v.prescriptions.filter((r) => r.issuedAt);

  return (
    <div className="flex flex-col gap-5">
      <PatientHead page={page}>
        <p className="rounded-full bg-green-soft px-4 py-1.5 font-medium text-green-deep">
          {tx("موقّعة", "Signed")} {f.date(v.signedAt ?? v.startedAt)}{f.sep}{f.time(v.signedAt ?? v.startedAt)}
        </p>
      </PatientHead>

      {isToday && (
        <div className="flex flex-wrap items-center gap-2 rounded-carton bg-carton px-5 py-4 sm:px-7">
          {next && next.patient.id !== patient.id ? (
            <Button look="main" busy={busyId === next.id} onClick={() => start({ appointmentId: next.id })}>
              {tx(`التالي: ${name(next.patient)}`, `Next: ${name(next.patient)}`)}
            </Button>
          ) : (
            <Link to="/" className={buttonClass({ look: "main" })}>
              {tx("الرجوع إلى اليوم", "Back to today")}
            </Link>
          )}
          {v.followUpDays && <FollowUpButton patient={patient} days={v.followUpDays} from={dayOf(v.startedAt)} onBook={(book) => setOpen({ book })} />}
        </div>
      )}

      <ol>
        <VisitCardFull visit={v} />
      </ol>

      <section className="rounded-carton bg-carton p-5 sm:p-7">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">{tx("الوصفات", "Prescriptions")}</h2>
          <Button size="sm" look="soft" onClick={() => setOpen("rx")}>
            {tx("وصفة جديدة", "New prescription")}
          </Button>
        </div>
        {issued.length === 0 && <p className="text-ink-2">{tx("لم تُكتب وصفة في هذه الزيارة.", "No prescription was written in this visit.")}</p>}
        {issued.map((r) => (
          <div key={r.id} className="flex flex-wrap items-start justify-between gap-3 border-t border-line py-4 first-of-type:border-t-0">
            <div className={cx(r.voidedAt && "text-ink-3")}>
              <p className="font-semibold">
                {tx("رقم", "No.")} {r.rxNo}
              </p>
              <ul className={cx(r.voidedAt && "line-through")}>
                {r.items.map((i, n) => (
                  <li key={n}>
                    <RxLine item={i} note />
                  </li>
                ))}
              </ul>
              {r.overrideReason && <p className="text-red">{tx("صُرفت رغم الحساسية:", "Given despite the allergy:")} {r.overrideReason}</p>}
              {r.voidedAt && <p>{tx("ملغاة:", "Cancelled:")} {r.voidReason}</p>}
            </div>
            {!r.voidedAt && (
              <div className="flex gap-2">
                <a href={`/print/rx/${r.id}`} target="_blank" rel="noreferrer" className={buttonClass({ size: "sm" })}>
                  <Printer className="size-4" aria-hidden />
                  {tx("طباعة", "Print")}
                </a>
                <Button size="sm" look="quiet" className="hover:text-red" onClick={() => setOpen({ void: r })}>
                  {tx("إلغاء الوصفة", "Cancel it")}
                </Button>
              </div>
            )}
          </div>
        ))}
      </section>

      <section className="rounded-carton bg-carton p-5 sm:p-7">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-xl font-semibold">{tx("ملحقات", "Added notes")}</h2>
          <Button size="sm" look="soft" onClick={() => setOpen("note")}>
            {tx("إضافة ملحق", "Add a note")}
          </Button>
        </div>
        {v.addenda.length === 0 && <p className="text-ink-2">{tx("لم يُضف شيء بعد التوقيع.", "Nothing was added after signing.")}</p>}
        {v.addenda.map((a) => (
          <div key={a.id} className="border-t border-line py-3 first-of-type:border-t-0">
            <p className="whitespace-pre-line">{a.body}</p>
            <p className="text-sm text-ink-3">
              {lang === "ar" ? a.authorAr : a.authorEn || a.authorAr}{f.sep}{f.date(a.createdAt)} {f.time(a.createdAt)}
            </p>
          </div>
        ))}
      </section>

      {open === "note" && <OneText title={tx("إضافة ملحق", "Add a note")} label={tx("الملحق", "Note")} path={`/visits/${v.id}/addenda`} field="body" done={tx("أُضيف الملحق", "Note added")} onClose={() => setOpen(null)} />}
      {open === "rx" && <NewRx page={page} onClose={() => setOpen(null)} />}
      {open && typeof open === "object" && "void" in open && <OneText danger title={tx("إلغاء الوصفة", "Cancel the prescription")} label={tx("سبب الإلغاء", "Reason")} path={`/prescriptions/${open.void.id}/void`} field="reason" done={tx("أُلغيت الوصفة", "Prescription cancelled")} onClose={() => setOpen(null)} />}
      {open && typeof open === "object" && "book" in open && <BookingDialog {...open.book} onClose={() => setOpen(null)} />}
    </div>
  );
}

function VisitCardFull({ visit: v }: { visit: Visit }) {
  const { tx } = useLang();
  const f = useFormat();
  const rows: [string, string][] = [
    [tx("الشكوى", "Complaint"), v.complaint],
    [tx("القياسات", "Measurements"), VITALS.filter((x) => v[x.key] !== null).map((x) => `${tx(x.ar, x.en)} ${v[x.key]}`).join(f.sep)],
    [tx("الفحص", "Findings"), v.findings],
    [tx("التشخيص", "Diagnosis"), v.diagnosis],
    [tx("الخطة", "Plan"), v.plan],
    [tx("المراجعة", "Follow-up"), v.followUpDays ? tx(`بعد ${arCount(v.followUpDays, "يوم", "يومين", "أيام", "يومًا")}`, `in ${v.followUpDays} days`) : ""]
  ];
  return (
    <li className="rounded-carton bg-carton p-5 sm:p-7">
      <dl className="grid gap-x-8 gap-y-4 sm:grid-cols-[8rem_1fr]">
        {rows.filter(([, text]) => text.trim()).map(([k, text]) => (
          <div key={k} className="sm:contents">
            <dt className="text-ink-3">{k}</dt>
            <dd className="max-w-[70ch] whitespace-pre-line">{text}</dd>
          </div>
        ))}
      </dl>
    </li>
  );
}

const refreshVisit = () => void queryClient.invalidateQueries({ queryKey: ["visit"] });

function OneText({ title, label, path, field, done, danger, onClose }: { title: string; label: string; path: string; field: string; done: string; danger?: boolean; onClose: () => void }) {
  const { say, fail } = useToast();
  const [text, setText] = useState("");
  const save = useChange(
    () => send("POST", path, { [field]: text }),
    () => {
      say(done);
      refreshVisit();
      onClose();
    }
  );
  return (
    <Dialog
      title={title}
      onClose={onClose}
      footer={
        <Button look={danger ? "danger" : "main"} busy={save.isPending} disabled={!text.trim()} onClick={() => save.mutate(undefined, { onError: fail })}>
          {title}
        </Button>
      }
    >
      <Field label={label}>{(p) => <textarea {...p} autoFocus rows={3} className="field" value={text} onChange={(e) => setText(e.target.value)} />}</Field>
    </Dialog>
  );
}

function NewRx({ page, onClose }: { page: Page; onClose: () => void }) {
  const { tx } = useLang();
  const { say, fail } = useToast();
  const [rx, setRx] = useState<RxDraft>({ items: [emptyItem()], advice: "", overrideReason: "" });
  const save = useChange(
    () => send("POST", `/visits/${page.visit.id}/prescriptions`, writtenItems(rx)),
    () => {
      say(tx("صدرت الوصفة", "Prescription issued"));
      refreshVisit();
      onClose();
    }
  );
  return (
    <Dialog
      wide
      title={tx("وصفة جديدة", "New prescription")}
      onClose={onClose}
      footer={
        <Button look="main" busy={save.isPending} disabled={writtenItems(rx).items.length === 0 || isBlocked(rx, page.patient.allergies)} onClick={() => save.mutate(undefined, { onError: fail })}>
          {tx("إصدار الوصفة", "Issue prescription")}
        </Button>
      }
    >
      <RxEditor value={rx} allergies={page.patient.allergies} onChange={setRx} />
    </Dialog>
  );
}

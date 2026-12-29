import { ArrowRight, Check, CloudOff, LoaderCircle, NotebookPen, Plus, Printer, Sparkles } from "lucide-react";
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
import { AllergyTag, Avatar, Button, buttonClass, Card, chip, cx, Dialog, Field, FileNo, Loading, pill } from "../ui/kit.js";
import { useToast } from "../ui/toast.js";
import { VisitCard } from "./patient.js";

export default function VisitPage() {
  const { id = "" } = useParams();
  const { tx } = useLang();
  const visit = useVisit(id);
  if (visit.isError && !visit.data) {
    return (
      <Card>
        <p className="text-red-ink">{problemText(visit.error, tx)}</p>
      </Card>
    );
  }
  if (!visit.data) {
    return (
      <Card flush>
        <Loading rows={9} />
      </Card>
    );
  }
  const { visit: v } = visit.data;
  return v.signedAt ? <Signed key={`${id}-signed`} page={visit.data} /> : <Editor key={id} page={visit.data} onReload={() => visit.refetch()} />;
}

/** Stays at the top while the doctor writes, so the allergy and the save state are always in sight. */
function PatientHead({ page, tag, children }: { page: Page; tag: ReactNode; children?: ReactNode }) {
  const { tx, name } = useLang();
  const f = useFormat();
  const { patient: p, visit: v } = page;
  return (
    <header className="z-20 flex flex-wrap items-center justify-between gap-x-6 gap-y-4 rounded-card border border-line bg-card px-5 py-4 shadow-card sm:px-6 lg:sticky lg:top-21">
      <div className="flex min-w-0 items-center gap-4">
        <Avatar id={p.id} name={name(p)} className="size-14 text-base" />
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1.5">
            <h1 className="text-xl leading-snug font-bold">
              <Link to={`/patients/${p.id}`} className="hover:underline hover:decoration-line-2 hover:underline-offset-4">
                {name(p)}
              </Link>
            </h1>
            {tag}
            {p.allergies.length > 0 ? <AllergyTag allergies={p.allergies} /> : <span className={cx(pill, "bg-mute text-ink-2")}>{tx("لا توجد حساسية مسجلة", "No allergies recorded")}</span>}
          </div>
          <p className="text-ink-2">
            <FileNo no={p.fileNo} />{f.sep}{f.gender(p.gender)}{f.sep}{f.age(p.birthDate)}{f.sep}{f.pair(TYPE[v.type])}
            {p.conditions.length > 0 && `${f.sep}${p.conditions.join(f.sep)}`}
          </p>
        </div>
      </div>
      {children}
    </header>
  );
}

const BackToday = () => {
  const { tx } = useLang();
  return (
    <Link to="/" className="-my-1 inline-flex items-center gap-2 self-start font-medium text-ink-2 hover:text-ink">
      <ArrowRight className="size-4.5 ltr:-scale-x-100" aria-hidden />
      {tx("مرضى اليوم", "Today's patients")}
    </Link>
  );
};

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
      <BackToday />
      <PatientHead page={page} tag={<span className={cx(pill, "bg-brand-soft text-brand-ink")}>{tx("عندك الآن", "With you now")}</span>}>
        <div className="flex items-center justify-between gap-4 max-lg:fixed max-lg:inset-x-0 max-lg:bottom-[calc(4rem+env(safe-area-inset-bottom))] max-lg:z-30 max-lg:border-t max-lg:border-line max-lg:bg-card max-lg:px-4 max-lg:py-2.5">
          <SaveNote state={state} />
          <div className="flex gap-2.5">
            {empty && (
              <Button look="quiet" busy={undo.isPending} onClick={() => undo.mutate(undefined, { onError: fail })}>
                {tx("فُتحت بالخطأ", "Opened by mistake")}
              </Button>
            )}
            <Button look="main" disabled={state === "conflict"} onClick={() => void askSign()}>
              <Check className="size-4.5" aria-hidden />
              {tx("إنهاء الزيارة", "Finish the visit")}
            </Button>
          </div>
        </div>
      </PatientHead>
      {state === "conflict" && (
        <div role="alert" className="flex flex-wrap items-center justify-between gap-3 rounded-card bg-red px-5 py-3 font-medium text-white">
          {tx("الزيارة تغيّرت في نافذة أخرى. ما كتبته هنا بعد ذلك لم يُحفظ.", "This visit changed in another window. What you wrote here after that was not saved.")}
          <Button size="sm" onClick={() => void onReload().then(() => window.location.reload())}>
            {tx("حمّل آخر نسخة", "Load the latest")}
          </Button>
        </div>
      )}

      <div className="grid gap-5 max-lg:pb-16 xl:grid-cols-[minmax(0,1fr)_19rem] 2xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card title={tx("الكشف", "Consultation")}>
            <div className="flex flex-col gap-5">
              {assistant && <Tidy onFill={(out) => edit(Object.fromEntries(TEXTS.filter((k) => out[k]).map((k) => [k, notes[k].trim() ? `${notes[k].trim()}\n${out[k]}` : out[k]])))} />}
              <fieldset>
                <legend className="sr-only">{tx("القياسات", "Measurements")}</legend>
                <div className="grid grid-cols-2 gap-x-3 gap-y-4 sm:grid-cols-3 lg:grid-cols-6 xl:max-side:grid-cols-3">
                  {VITALS.map((v) => (
                    <VitalInput key={v.key} spec={v} value={notes[v.key]} onChange={(n) => edit({ [v.key]: n })} />
                  ))}
                </div>
              </fieldset>
              <div className="grid gap-x-5 gap-y-5 lg:grid-cols-2">
                <Field label={tx("شكوى المريض", "Complaint")}>{(p) => <textarea {...p} rows={3} className="field" value={notes.complaint} onChange={(e) => edit({ complaint: e.target.value })} />}</Field>
                <Field label={tx("الفحص", "Findings")}>{(p) => <textarea {...p} rows={3} className="field" value={notes.findings} onChange={(e) => edit({ findings: e.target.value })} />}</Field>
                <Field label={tx("التشخيص", "Diagnosis")} error={missing ? tx("اكتب التشخيص قبل التوقيع", "Write the diagnosis before signing") : undefined}>
                  {(p) => <textarea {...p} id="diagnosis" aria-label={tx("التشخيص", "Diagnosis")} rows={2} className="field font-semibold" value={notes.diagnosis} onChange={(e) => edit({ diagnosis: e.target.value.replace(/\n/g, " ") })} />}
                </Field>
                <Field label={tx("الخطة", "Plan")}>{(p) => <textarea {...p} rows={2} className="field" value={notes.plan} onChange={(e) => edit({ plan: e.target.value })} />}</Field>
              </div>
            </div>
          </Card>

          <Card title={tx("الوصفة", "Prescription")}>
            <RxEditor value={rx} allergies={patient.allergies} onChange={editRx} last={lastRx} />
          </Card>

          <Card>
            <FollowUp value={notes.followUpDays} onChange={(followUpDays) => edit({ followUpDays })} />
          </Card>
        </div>

        <Card title={tx("الزيارات السابقة", "Earlier visits")} className="self-start xl:sticky xl:top-48">
          {history.length === 0 ? (
            <p className="text-ink-2">{tx("هذه أول زيارة للعيادة.", "First visit to the clinic.")}</p>
          ) : (
            <ol className="flex flex-col gap-2.5 xl:max-h-[calc(100dvh-19rem)] xl:overflow-y-auto">
              {history.map((v, i) => (
                <VisitCard key={v.id} visit={v} open={i === 0} slim />
              ))}
            </ol>
          )}
        </Card>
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
            {blocked && <p className="rounded-field bg-red px-3.5 py-2.5 font-medium text-white">{tx("في الوصفة دواء عند المريض حساسية منه. غيّره، أو اكتب سبب صرفه.", "The prescription has a medicine this patient is allergic to. Change it, or write the reason.")}</p>}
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
    <fieldset className="flex flex-wrap items-center gap-x-6 gap-y-3">
      <legend className="float-start text-title font-semibold max-sm:mb-1">{tx("المراجعة بعد", "Follow-up in")}</legend>
      <div className="flex flex-wrap gap-2">
        {options.map(([n, label]) => (
          <button key={label} type="button" aria-pressed={value === n} onClick={() => onChange(n)} className={chip(value === n, "min-h-10.5 px-4")}>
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
    <p role="status" className={cx("flex items-center gap-2 text-sm", bad ? "font-medium text-red-ink" : "text-ink-2")}>
      {state === "saved" ? <Check className="size-4 text-done-ink" aria-hidden /> : bad ? <CloudOff className="size-4" aria-hidden /> : <LoaderCircle className="size-4 animate-spin" aria-hidden />}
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
    <details className="rounded-card bg-brand-soft">
      <summary className="flex min-h-12 list-none items-center gap-2.5 px-4 font-medium text-brand-ink">
        <Sparkles className="size-4.5" aria-hidden />
        {tx("اكتب بسرعة، ورِفق يوزّعها على الخانات", "Write quickly, and Rifq sorts it into the boxes")}
      </summary>
      <form onSubmit={(e) => void run(e)} className="flex flex-col items-start gap-3 px-4 pb-4">
        <textarea className="field" rows={3} maxLength={3000} value={text} onChange={(e) => setText(e.target.value)} aria-label={tx("ملاحظات سريعة", "Quick notes")} placeholder={tx("مثال: صداع من يومين مع غثيان، الضغط 130/85، شقيقة، راحة وسوائل", "For example: headache for two days with nausea, BP 130/85, migraine, rest and fluids")} />
        <Button look="main" type="submit" busy={busy} disabled={!text.trim()}>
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
      <BackToday />
      <PatientHead
        page={page}
        tag={
          <span className={cx(pill, "bg-done-soft text-done-ink")}>
            {tx("موقّعة", "Signed")} {f.date(v.signedAt ?? v.startedAt)}{f.sep}{f.time(v.signedAt ?? v.startedAt)}
          </span>
        }
      >
        {isToday && (
          <div className="flex flex-wrap items-center gap-2.5">
            {v.followUpDays && <FollowUpButton patient={patient} days={v.followUpDays} from={dayOf(v.startedAt)} onBook={(book) => setOpen({ book })} />}
            {next && next.patient.id !== patient.id && (
              <Button look="main" busy={busyId === next.id} onClick={() => start({ appointmentId: next.id })}>
                {tx(`التالي: ${name(next.patient)}`, `Next: ${name(next.patient)}`)}
              </Button>
            )}
          </div>
        )}
      </PatientHead>

      <div className="grid gap-5 xl:grid-cols-[minmax(0,1fr)_19rem] 2xl:grid-cols-[minmax(0,1fr)_23rem]">
        <div className="flex min-w-0 flex-col gap-5">
          <Card title={tx("الكشف", "Consultation")}>
            <Summary visit={v} />
          </Card>
          <Card
            title={tx("الوصفات", "Prescriptions")}
            action={
              <Button size="sm" look="soft" onClick={() => setOpen("rx")}>
                <Plus className="size-4" aria-hidden />
                {tx("وصفة جديدة", "New prescription")}
              </Button>
            }
          >
            {issued.length === 0 && <p className="text-ink-2">{tx("لم تُكتب وصفة في هذه الزيارة.", "No prescription was written in this visit.")}</p>}
            {issued.map((r) => (
              <div key={r.id} className="flex flex-wrap items-start justify-between gap-3 border-t border-line py-4 first-of-type:border-t-0 first-of-type:pt-1 last:pb-0">
                <div className={cx("min-w-0", r.voidedAt && "text-ink-3")}>
                  <p className="text-sm text-ink-3">
                    {tx("وصفة", "Prescription")} {r.rxNo}
                  </p>
                  <ul className={cx("flex flex-col gap-1", r.voidedAt && "line-through")}>
                    {r.items.map((i, n) => (
                      <li key={n}>
                        <RxLine item={i} note />
                      </li>
                    ))}
                  </ul>
                  {r.advice && <p className="mt-1 text-ink-2">{r.advice}</p>}
                  {r.overrideReason && <p className="mt-1 text-red-ink">{tx("صُرفت رغم الحساسية:", "Given despite the allergy:")} {r.overrideReason}</p>}
                  {r.voidedAt && <p className="mt-1">{tx("ملغاة:", "Cancelled:")} {r.voidReason}</p>}
                </div>
                {!r.voidedAt && (
                  <div className="flex gap-2">
                    <a href={`/print/rx/${r.id}`} target="_blank" rel="noreferrer" className={buttonClass({ size: "sm" })}>
                      <Printer className="size-4" aria-hidden />
                      {tx("طباعة", "Print")}
                    </a>
                    <Button size="sm" look="quiet" className="hover:text-red-ink" onClick={() => setOpen({ void: r })}>
                      {tx("إلغاء الوصفة", "Cancel it")}
                    </Button>
                  </div>
                )}
              </div>
            ))}
          </Card>
        </div>

        <div className="grid content-start gap-5 md:max-xl:grid-cols-2">
          <Card
            title={tx("ملحقات", "Added notes")}
            action={
              <Button size="sm" look="soft" onClick={() => setOpen("note")}>
                <NotebookPen className="size-4" aria-hidden />
                {tx("إضافة ملحق", "Add a note")}
              </Button>
            }
          >
            {v.addenda.length === 0 && <p className="text-ink-2">{tx("لم يُضف شيء بعد التوقيع.", "Nothing was added after signing.")}</p>}
            {v.addenda.map((a) => (
              <div key={a.id} className="border-t border-line py-3 first-of-type:border-t-0 first-of-type:pt-0 last:pb-0">
                <p className="whitespace-pre-line">{a.body}</p>
                <p className="text-sm text-ink-3">
                  {lang === "ar" ? a.authorAr : a.authorEn || a.authorAr}{f.sep}{f.date(a.createdAt)} {f.time(a.createdAt)}
                </p>
              </div>
            ))}
          </Card>
          <Card title={tx("الزيارات السابقة", "Earlier visits")}>
            {page.history.length === 0 ? (
              <p className="text-ink-2">{tx("هذه أول زيارة للعيادة.", "First visit to the clinic.")}</p>
            ) : (
              <ol className="flex flex-col gap-2.5">
                {page.history.slice(0, 4).map((h) => (
                  <VisitCard key={h.id} visit={h} slim />
                ))}
              </ol>
            )}
          </Card>
        </div>
      </div>

      {open === "note" && <OneText title={tx("إضافة ملحق", "Add a note")} label={tx("الملحق", "Note")} path={`/visits/${v.id}/addenda`} field="body" done={tx("أُضيف الملحق", "Note added")} onClose={() => setOpen(null)} />}
      {open === "rx" && <NewRx page={page} onClose={() => setOpen(null)} />}
      {open && typeof open === "object" && "void" in open && <OneText danger title={tx("إلغاء الوصفة", "Cancel the prescription")} label={tx("سبب الإلغاء", "Reason")} path={`/prescriptions/${open.void.id}/void`} field="reason" done={tx("أُلغيت الوصفة", "Prescription cancelled")} onClose={() => setOpen(null)} />}
      {open && typeof open === "object" && "book" in open && <BookingDialog {...open.book} onClose={() => setOpen(null)} />}
    </div>
  );
}

function Summary({ visit: v }: { visit: Visit }) {
  const { tx } = useLang();
  const taken = VITALS.filter((x) => v[x.key] !== null);
  const rows: [string, string][] = [
    [tx("التشخيص", "Diagnosis"), v.diagnosis],
    [tx("الشكوى", "Complaint"), v.complaint],
    [tx("الفحص", "Findings"), v.findings],
    [tx("الخطة", "Plan"), v.plan],
    [tx("المراجعة", "Follow-up"), v.followUpDays ? tx(`بعد ${arCount(v.followUpDays, "يوم", "يومين", "أيام", "يومًا")}`, `in ${v.followUpDays} days`) : ""]
  ];
  return (
    <div className="flex flex-col gap-5">
      {taken.length > 0 && (
        <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3 2xl:grid-cols-6">
          {taken.map((x) => (
            <div key={x.key} className="rounded-field bg-ground px-3.5 py-2.5">
              <dt className="text-sm text-ink-3">{tx(x.ar, x.en)}</dt>
              <dd className="font-semibold">
                <bdi dir="ltr">
                  {v[x.key]} <span className="text-sm font-normal text-ink-3">{x.unit}</span>
                </bdi>
              </dd>
            </div>
          ))}
        </dl>
      )}
      <dl className="grid gap-x-10 gap-y-5 lg:grid-cols-2">
        {rows.filter(([, text]) => text.trim()).map(([k, text], i) => (
          <div key={k}>
            <dt className="text-sm text-ink-3">{k}</dt>
            <dd className={cx("max-w-[70ch] whitespace-pre-line", i === 0 && "font-semibold")}>{text}</dd>
          </div>
        ))}
      </dl>
    </div>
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

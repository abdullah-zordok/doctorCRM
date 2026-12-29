import { ArrowUp, CalendarCheck, LoaderCircle } from "lucide-react";
import { type FormEvent, useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { addDays, dayOf } from "../../shared/time.js";
import type { AssistantReply, BookingOffer, Invoice, Slot, Today } from "../../shared/types.js";
import { askAssistant, queryClient, send, useChange, usePatient } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { minutesSince, TYPE, useFormat } from "../lib/format.js";
import { type Tx, useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { Button, cx, Dialog, FileNo } from "../ui/kit.js";
import { useToast } from "../ui/toast.js";

type Line = { id: number; from: "me" | "rifq"; text: string; bad?: boolean; reply?: AssistantReply };

/**
 * Ready questions are answered from the clinic's data without any model, so the
 * panel stays useful when the free allowance is used up. Typed questions go to the model.
 */
export function AssistantPanel({ patientId, onClose }: { patientId: string | null; onClose: () => void }) {
  const { tx, lang, name } = useLang();
  const f = useFormat();
  const { assistant, isDoctor } = useSession();
  const open = usePatient(patientId);
  const [lines, setLines] = useState<Line[]>([]);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const end = useRef<HTMLDivElement>(null);
  const nextId = useRef(1);

  useEffect(() => {
    end.current?.scrollIntoView({ block: "end" });
  }, [lines, busy]);

  const add = (line: Omit<Line, "id">) => setLines((old) => [...old, { ...line, id: nextId.current++ }]);

  const run = async (question: string, answer: () => Promise<Omit<Line, "id" | "from">>) => {
    if (busy) return;
    add({ from: "me", text: question });
    setBusy(true);
    try {
      add({ from: "rifq", ...(await answer()) });
    } catch (error) {
      add({ from: "rifq", text: problemText(error, tx), bad: true });
    } finally {
      setBusy(false);
    }
  };

  const ask = (question: string) =>
    run(question, async () => {
      const history = lines.filter((l) => !l.bad).slice(-6).map((l) => ({ role: l.from === "me" ? "user" : "assistant", text: l.text.slice(0, 1500) }));
      const reply = await askAssistant({ message: question, patientId, lang, history });
      return { text: reply.text, reply };
    });

  const submit = (e: FormEvent) => {
    e.preventDefault();
    const question = text.trim();
    if (!question) return;
    setText("");
    void ask(question);
  };

  const ready = [
    { q: tx("من التالي؟", "Who is next?"), run: () => whoIsNext(tx, f, name) },
    { q: tx("أقرب وقت فاضي؟", "Nearest free time?"), run: () => nearestFree(tx, f) },
    { q: tx("من عليه مبلغ؟", "Who still owes?"), run: () => whoOwes(tx, f, name) }
  ];
  const file = open.data?.patient;
  const typed = assistant
    ? [
        ...(isDoctor && file ? [tx(`لخّص آخر زيارات ${file.nameAr}`, `Sum up the last visits of ${name(file)}`)] : []),
        ...(file ? [tx(`جهّز موعد مراجعة لـ${file.nameAr} الأسبوع القادم`, `Prepare a follow-up for ${name(file)} next week`)] : [])
      ]
    : [];

  return (
    <Dialog
      side
      title={tx("اسأل رِفق", "Ask Rifq")}
      onClose={onClose}
      footer={
        assistant ? (
          <form onSubmit={submit} className="flex w-full items-end gap-2">
            <label className="sr-only" htmlFor="ask">
              {tx("سؤالك", "Your question")}
            </label>
            <textarea
              id="ask"
              rows={1}
              className="field !min-h-11 flex-1 !max-h-32"
              value={text}
              maxLength={600}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing) submit(e);
              }}
              placeholder={tx("اكتب سؤالك عن العيادة", "Ask about the clinic")}
            />
            <Button look="main" size="icon" type="submit" disabled={busy || !text.trim()} aria-label={tx("إرسال", "Send")}>
              <ArrowUp className="size-5" aria-hidden />
            </Button>
          </form>
        ) : (
          <p className="w-full text-sm text-ink-2">{tx("الكتابة الحرة غير مفعّلة حاليًا. الأسئلة الجاهزة تعمل.", "Free typing is off right now. The ready questions work.")}</p>
        )
      }
    >
      <div className="flex min-h-full flex-col gap-3">
        {lines.length === 0 && (
          <p className="text-ink-2">
            {tx("يجيب من بيانات العيادة فقط، ولا يشخّص ولا يقترح دواء. راجع إجابته قبل أن تعتمد عليها.", "It answers from this clinic's data only. It does not diagnose or suggest medicine. Check its answer before relying on it.")}
          </p>
        )}
        <div className="flex flex-col gap-3" aria-live="polite">
          {lines.map((l) => (
            <div key={l.id} className={cx("flex max-w-[88%] flex-col items-start gap-2.5 rounded-card px-4 py-2.5", l.from === "me" ? "self-end bg-brand text-white" : l.bad ? "self-start bg-red-soft text-red-ink" : "self-start bg-ground")}>
              <p className="whitespace-pre-line">{l.text}</p>
              {l.reply && <Extras reply={l.reply} onClose={onClose} />}
            </div>
          ))}
          {busy && (
            <p role="status" className="flex items-center gap-2 self-start rounded-card bg-ground px-4 py-2.5 text-ink-2">
              <LoaderCircle className="size-4 animate-spin" aria-hidden />
              {tx("لحظة", "One moment")}
            </p>
          )}
        </div>
        <div className="mt-auto flex flex-wrap gap-2 pt-3">
          {ready.map((r) => (
            <Button key={r.q} size="sm" look="soft" disabled={busy} onClick={() => void run(r.q, async () => ({ text: await r.run() }))}>
              {r.q}
            </Button>
          ))}
          {typed.map((q) => (
            <Button key={q} size="sm" className="!h-auto !whitespace-normal py-1.5 text-start" disabled={busy} onClick={() => void ask(q)}>
              {q}
            </Button>
          ))}
        </div>
        <div ref={end} />
      </div>
    </Dialog>
  );
}

function Extras({ reply, onClose }: { reply: AssistantReply; onClose: () => void }) {
  const { tx, lang, name } = useLang();
  return (
    <>
      {reply.allergy && (
        <p className="rounded-field bg-red px-3 py-2 font-medium text-white">
          {tx(`تنبيه: عند ${reply.allergy.nameAr} حساسية من ${reply.allergy.substance}، و${reply.allergy.drugAr} منها.`, `Warning: ${name(reply.allergy)} is allergic to ${reply.allergy.substance}, and ${reply.allergy.drugEn} belongs to it.`)}
        </p>
      )}
      {reply.offer && <Offer offer={reply.offer} />}
      {reply.patients.length > 0 && (
        <span className="flex flex-wrap gap-2">
          {reply.patients.map((p) => (
            <Link key={p.id} to={`/patients/${p.id}`} onClick={onClose} className="inline-flex min-h-9 items-center gap-2 rounded-field border border-line-2 bg-card px-3 text-sm font-medium hover:border-ink-3">
              {lang === "ar" ? p.nameAr : p.nameEn || p.nameAr}
              <FileNo no={p.fileNo} className="text-ink-3" />
            </Link>
          ))}
        </span>
      )}
    </>
  );
}

function Offer({ offer }: { offer: BookingOffer }) {
  const { tx, name } = useLang();
  const f = useFormat();
  const { say, fail } = useToast();
  const book = useChange(
    () => send("POST", "/appointments", { patientId: offer.patientId, startsAt: offer.startsAt, type: offer.type, note: "" }),
    () => say(tx("حُجز الموعد", "Booked"))
  );
  return (
    <div className="flex w-full flex-col gap-2 rounded-field border border-line-2 bg-card p-3">
      <p>
        <strong className="font-semibold">{name(offer)}</strong>{f.sep}{f.pair(TYPE[offer.type])}
        <br />
        {f.dayLong(dayOf(offer.startsAt))}{f.sep}{f.time(offer.startsAt)}
      </p>
      <Button look="main" size="sm" busy={book.isPending} disabled={book.isSuccess} onClick={() => book.mutate(undefined, { onError: fail })}>
        <CalendarCheck className="size-4" aria-hidden />
        {book.isSuccess ? tx("تم الحجز", "Booked") : tx("تأكيد الحجز", "Confirm booking")}
      </Button>
    </div>
  );
}

type Format = ReturnType<typeof useFormat>;
type Name = ReturnType<typeof useLang>["name"];

async function whoIsNext(tx: Tx, f: Format, name: Name) {
  const day = await queryClient.fetchQuery({ queryKey: ["today"], queryFn: () => send<Today>("GET", "/today"), staleTime: 0 });
  const inside = day.appointments.find((a) => a.status === "in_visit");
  const waiting = day.appointments.filter((a) => a.status === "arrived").sort((a, b) => (a.arrivedAt ?? "").localeCompare(b.arrivedAt ?? ""));
  const coming = day.appointments.find((a) => a.status === "booked");
  const out: string[] = [];
  if (inside) out.push(tx(`عند الطبيب الآن: ${name(inside.patient)}.`, `With the doctor now: ${name(inside.patient)}.`));
  if (waiting[0]) {
    const mins = f.minutes(minutesSince(waiting[0].arrivedAt, Date.now()));
    out.push(tx(`التالي: ${name(waiting[0].patient)}، ينتظر منذ ${mins}.`, `Next: ${name(waiting[0].patient)}, waiting ${mins}.`));
    if (waiting.length > 1) out.push(tx(`وبعده في الانتظار: ${waiting.slice(1).map((a) => name(a.patient)).join("، ")}.`, `Then: ${waiting.slice(1).map((a) => name(a.patient)).join(", ")}.`));
  } else if (coming) out.push(tx(`لا أحد في الانتظار. الموعد القادم ${f.time(coming.startsAt)}: ${name(coming.patient)}.`, `No one is waiting. The next booking is ${f.time(coming.startsAt)}: ${name(coming.patient)}.`));
  else out.push(tx("لا أحد في الانتظار، ولا مواعيد باقية اليوم.", "No one is waiting and no bookings are left today."));
  return out.join("\n");
}

async function nearestFree(tx: Tx, f: Format) {
  const today = dayOf(new Date());
  for (let i = 0; i < 14; i++) {
    const day = addDays(today, i);
    const free = (await send<Slot[]>("GET", `/slots?day=${day}`)).filter((s) => !s.taken && !s.past);
    if (free[0]) {
      const more = free.slice(1, 4).map((s) => f.time(s.startsAt));
      return tx(`${f.dayLong(day)} الساعة ${f.time(free[0].startsAt)}.${more.length ? `\nوبعدها: ${more.join("، ")}.` : ""}`, `${f.dayLong(day)} at ${f.time(free[0].startsAt)}.${more.length ? `\nThen: ${more.join(", ")}.` : ""}`);
    }
  }
  return tx("لا يوجد وقت فاضي خلال أسبوعين.", "No free time in the next two weeks.");
}

async function whoOwes(tx: Tx, f: Format, name: Name) {
  const bills = await send<Invoice[]>("GET", "/invoices?unpaid=1");
  if (bills.length === 0) return tx("لا أحد. كل الفواتير مدفوعة.", "No one. Every bill is paid.");
  const by = new Map<string, { name: string; due: number }>();
  for (const b of bills) by.set(b.patient.id, { name: name(b.patient), due: (by.get(b.patient.id)?.due ?? 0) + b.due });
  const list = [...by.values()].sort((a, b) => b.due - a.due);
  const total = f.money(list.reduce((n, x) => n + x.due, 0));
  const lines = list.slice(0, 8).map((x) => `${x.name}: ${f.money(x.due)}`);
  return [tx(`المجموع ${total}.`, `${total} in total.`), ...lines, ...(list.length > 8 ? [tx(`و${list.length - 8} غيرهم في صفحة الحسابات.`, `and ${list.length - 8} more in Accounts.`)] : [])].join("\n");
}

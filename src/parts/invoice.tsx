import { CircleCheckBig, Plus, Printer, Trash2 } from "lucide-react";
import { useState } from "react";
import { PAY_METHODS, type PayMethod } from "../../shared/flow.js";
import { formatRiyals, invoiceTotals, parseRiyals } from "../../shared/money.js";
import type { Invoice } from "../../shared/types.js";
import { send, useChange, useInvoice } from "../lib/api.js";
import { fieldText, problemText } from "../lib/errors.js";
import { METHOD, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { Button, buttonClass, Choice, cx, Dialog, Field, Loading, Money, PersonLine, pill } from "../ui/kit.js";
import { useToast } from "../ui/toast.js";

/** One bill: what it is for, what was paid, and taking the rest. */
export function InvoiceDialog({ id, onClose }: { id: string; onClose: () => void }) {
  const { tx } = useLang();
  const invoice = useInvoice(id);
  const [editing, setEditing] = useState(false);
  const data = invoice.data;
  return (
    <Dialog title={data ? tx(`فاتورة ${data.invoiceNo}`, `Bill ${data.invoiceNo}`) : tx("فاتورة", "Bill")} onClose={onClose}>
      {!data ? (
        invoice.isError ? <p className="text-red-ink">{problemText(invoice.error, tx)}</p> : <Loading rows={4} />
      ) : editing ? (
        <EditLines invoice={data} onDone={() => setEditing(false)} />
      ) : (
        <Bill invoice={data} onEdit={() => setEditing(true)} />
      )}
    </Dialog>
  );
}

export function PaidTag({ bill }: { bill: Pick<Invoice, "due" | "paid"> }) {
  const { tx } = useLang();
  if (bill.due <= 0) return <span className={cx(pill, "bg-done-soft text-done-ink")}>{tx("مدفوعة", "Paid")}</span>;
  if (bill.paid > 0) return <span className={cx(pill, "bg-wait-soft text-wait-ink")}>{tx("دُفع جزء", "Part paid")}</span>;
  return <span className={cx(pill, "bg-red-soft text-red-ink")}>{tx("لم تُدفع", "Not paid")}</span>;
}

function Bill({ invoice, onEdit }: { invoice: Invoice; onEdit: () => void }) {
  const { tx, lang } = useLang();
  const f = useFormat();
  const row = "flex items-baseline justify-between gap-4 py-1.5";
  return (
    <div className="flex flex-col gap-5">
      <div className="flex items-start justify-between gap-3">
        <PersonLine patient={invoice.patient} big />
        <span className="flex flex-col items-end gap-1">
          <PaidTag bill={invoice} />
          <span className="text-sm whitespace-nowrap text-ink-3">{f.date(invoice.createdAt)}</span>
        </span>
      </div>
      <div className="rounded-card border border-line px-4 py-2.5">
        {invoice.lines.map((l, i) => (
          <div key={i} className={row}>
            <span>{lang === "ar" ? l.label : l.labelEn || l.label}</span>
            <Money halalas={l.amount} />
          </div>
        ))}
        {invoice.discount > 0 && (
          <div className={row}>
            <span>{tx("خصم", "Discount")}</span>
            <span>
              −<Money halalas={invoice.discount} />
            </span>
          </div>
        )}
        {invoice.vatPayer !== "none" && (
          <div className={cx(row, "text-ink-2")}>
            <span>{invoice.vatPayer === "state" ? tx("ضريبة 15%، تتحملها الدولة عن المواطن", "VAT 15%, borne by the state for citizens") : tx("ضريبة 15%", "VAT 15%")}</span>
            <Money halalas={invoice.vat} className={invoice.vatPayer === "state" ? "line-through decoration-ink-3" : ""} />
          </div>
        )}
        <div className={cx(row, "mt-1 border-t border-line pt-3 text-lg font-semibold")}>
          <span>{tx("على المريض", "Patient pays")}</span>
          <Money halalas={invoice.total} />
        </div>
      </div>

      {invoice.payments.length > 0 && (
        <ul className="flex flex-col gap-1 rounded-card bg-ground px-4 py-2.5">
          {invoice.payments.map((p) => (
            <PaymentRow key={p.id} payment={p} />
          ))}
        </ul>
      )}

      {invoice.due > 0 ? (
        <PayForm key={invoice.due} invoice={invoice} />
      ) : (
        <p className="flex items-center gap-2 rounded-field bg-done-soft px-4 py-3 font-medium text-done-ink">
          <CircleCheckBig className="size-5" aria-hidden />
          {tx("مدفوعة بالكامل", "Paid in full")}
        </p>
      )}

      <div className="flex flex-wrap gap-2 border-t border-line pt-4">
        {invoice.paid > 0 && (
          <a href={`/print/receipt/${invoice.id}`} target="_blank" rel="noreferrer" className={buttonClass({ size: "sm" })}>
            <Printer className="size-4" aria-hidden />
            {tx("طباعة الإيصال", "Print receipt")}
          </a>
        )}
        {invoice.paid === 0 && (
          <Button size="sm" onClick={onEdit}>
            {tx("تعديل البنود أو خصم", "Edit items or discount")}
          </Button>
        )}
      </div>
    </div>
  );
}

function PaymentRow({ payment }: { payment: Invoice["payments"][number] }) {
  const { tx, lang } = useLang();
  const f = useFormat();
  const { fail, say } = useToast();
  const [asking, setAsking] = useState(false);
  const [reason, setReason] = useState("");
  const undo = useChange(
    () => send("POST", `/payments/${payment.id}/void`, { reason }),
    () => say(tx("أُلغيت الدفعة", "Payment cancelled"))
  );
  return (
    <li className="py-1.5">
      <div className="flex items-center justify-between gap-3">
        <span className={cx("min-w-0", payment.voidedAt && "text-ink-3 line-through")}>
          <Money halalas={payment.amount} className="font-semibold" /> {f.pair(METHOD[payment.method])}
          <span className="text-sm text-ink-3">
            {" "}
            {f.time(payment.createdAt)}{f.sep}{lang === "ar" ? payment.byAr : payment.byEn || payment.byAr}
          </span>
        </span>
        {!payment.voidedAt && !asking && (
          <button type="button" className="min-h-9 shrink-0 rounded-field px-3 text-sm text-ink-2 hover:bg-mute hover:text-red-ink" onClick={() => setAsking(true)}>
            {tx("إلغاء الدفعة", "Cancel payment")}
          </button>
        )}
      </div>
      {payment.voidedAt && <p className="text-sm text-ink-2">{tx("ملغاة:", "Cancelled:")} {payment.voidReason}</p>}
      {asking && !payment.voidedAt && (
        <form
          className="mt-2 flex flex-wrap gap-2"
          onSubmit={(e) => {
            e.preventDefault();
            undo.mutate(undefined, { onError: fail });
          }}
        >
          <input autoFocus required className="field min-w-0 flex-1 basis-48" value={reason} onChange={(e) => setReason(e.target.value)} placeholder={tx("سبب الإلغاء", "Reason")} aria-label={tx("سبب الإلغاء", "Reason")} />
          <Button look="danger" type="submit" busy={undo.isPending} disabled={!reason.trim()}>
            {tx("إلغاء الدفعة", "Cancel payment")}
          </Button>
          <Button look="quiet" onClick={() => setAsking(false)}>
            {tx("تراجع", "Back")}
          </Button>
        </form>
      )}
    </li>
  );
}

function PayForm({ invoice }: { invoice: Invoice }) {
  const { tx } = useLang();
  const f = useFormat();
  const { say, fail } = useToast();
  const [amount, setAmount] = useState(formatRiyals(invoice.due).replaceAll(",", ""));
  const [method, setMethod] = useState<PayMethod>("mada");
  const [requestId] = useState(() => crypto.randomUUID());
  const value = parseRiyals(amount);
  const error = value === null || value === 0 ? "amount" : value > invoice.due ? "over" : undefined;
  const save = useChange(
    () => send("POST", `/invoices/${invoice.id}/payments`, { amount: value, method, requestId }),
    () => say(tx(`استلمت ${f.money(value ?? 0)}`, `${f.money(value ?? 0)} received`))
  );
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (!error) save.mutate(undefined, { onError: fail });
      }}
    >
      <Field label={tx("المبلغ المستلم بالريال", "Amount received, SAR")} error={error === "over" ? tx(`المتبقي ${f.money(invoice.due)} فقط`, `Only ${f.money(invoice.due)} is left`) : amount ? fieldText(error, tx) : undefined}>
        {(p) => <input {...p} dir="ltr" inputMode="decimal" className="field text-center text-2xl font-semibold" value={amount} onChange={(e) => setAmount(e.target.value)} onFocus={(e) => e.target.select()} />}
      </Field>
      <Choice label={tx("طريقة الدفع", "Method")} wrap value={method} onChange={setMethod} options={PAY_METHODS.map((m) => ({ value: m, label: f.pair(METHOD[m]) }))} />
      <Button look="main" size="lg" type="submit" busy={save.isPending} disabled={Boolean(error)}>
        {value && !error ? tx(`استلام ${f.money(value)}`, `Take ${f.money(value)}`) : tx("استلام المبلغ", "Take payment")}
      </Button>
    </form>
  );
}

function EditLines({ invoice, onDone }: { invoice: Invoice; onDone: () => void }) {
  const { tx } = useLang();
  const f = useFormat();
  const { say, fail } = useToast();
  const [lines, setLines] = useState(() => invoice.lines.map((l) => ({ ...l, text: formatRiyals(l.amount).replaceAll(",", "") })));
  const [discount, setDiscount] = useState(invoice.discount ? formatRiyals(invoice.discount) : "");
  const parsed = lines.map((l) => ({ label: l.label.trim(), labelEn: l.labelEn, amount: parseRiyals(l.text) }));
  const off = discount.trim() ? parseRiyals(discount) : 0;
  const subtotal = parsed.reduce((n, l) => n + (l.amount ?? 0), 0);
  const valid = parsed.length > 0 && parsed.every((l) => l.label && l.amount !== null) && off !== null && off <= subtotal;
  const totals = invoiceTotals({ lines: parsed.map((l) => ({ amount: l.amount ?? 0 })), discount: off ?? 0, vatEnabled: invoice.vatPayer !== "none", isCitizen: invoice.vatPayer === "state" });
  const save = useChange(
    () => send("PUT", `/invoices/${invoice.id}`, { lines: parsed, discount: off }),
    () => {
      say(tx("عُدّلت الفاتورة", "Bill updated"));
      onDone();
    }
  );
  return (
    <form
      className="flex flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (valid) save.mutate(undefined, { onError: fail });
      }}
    >
      {lines.map((l, i) => (
        <div key={i} className="flex items-end gap-2">
          <Field label={tx("البند", "Item")} className="min-w-0 flex-1">
            {(p) => <input {...p} className="field" value={l.label} autoFocus={i === lines.length - 1 && !l.label} onChange={(e) => setLines((old) => old.map((x, j) => (j === i ? { ...x, label: e.target.value, labelEn: "" } : x)))} />}
          </Field>
          <Field label={tx("السعر", "Price")} className="w-28">
            {(p) => <input {...p} dir="ltr" inputMode="decimal" className="field text-center" value={l.text} aria-invalid={parseRiyals(l.text) === null} onChange={(e) => setLines((old) => old.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} />}
          </Field>
          <Button look="quiet" size="icon" disabled={lines.length === 1} aria-label={tx(`حذف ${l.label}`, `Remove ${l.label}`)} onClick={() => setLines((old) => old.filter((_, j) => j !== i))}>
            <Trash2 className="size-4.5" aria-hidden />
          </Button>
        </div>
      ))}
      <Button size="sm" look="soft" className="self-start" onClick={() => setLines((old) => [...old, { label: "", labelEn: "", amount: 0, text: "" }])}>
        <Plus className="size-4" aria-hidden />
        {tx("إضافة بند", "Add item")}
      </Button>
      <Field label={tx("خصم بالريال", "Discount, SAR")} error={off === null || off > subtotal ? tx("الخصم أكبر من المجموع أو غير صحيح", "Not valid, or more than the total") : undefined}>
        {(p) => <input {...p} dir="ltr" inputMode="decimal" className="field max-w-40 text-center" value={discount} onChange={(e) => setDiscount(e.target.value)} />}
      </Field>
      <div className="flex items-center justify-between border-t border-line pt-4">
        <span className="text-lg font-semibold">
          {tx("على المريض", "Patient pays")} {f.money(totals.total)}
        </span>
        <span className="flex gap-2">
          <Button look="quiet" onClick={onDone}>
            {tx("تراجع", "Back")}
          </Button>
          <Button look="main" type="submit" busy={save.isPending} disabled={!valid}>
            {tx("حفظ", "Save")}
          </Button>
        </span>
      </div>
    </form>
  );
}

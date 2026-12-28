import { useState } from "react";
import { addDays, dayOf } from "../../shared/time.js";
import type { Invoice } from "../../shared/types.js";
import { useInvoices } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { InvoiceDialog } from "../parts/invoice.js";
import { Choice, Empty, FileBlock, Loading, Money } from "../ui/kit.js";

type View = "unpaid" | "today" | "week" | "month";

export default function AccountsPage() {
  const { tx } = useLang();
  const f = useFormat();
  const [view, setView] = useState<View>("unpaid");
  const [open, setOpen] = useState<string | null>(null);
  const today = dayOf(new Date());
  const from = view === "week" ? addDays(today, -6) : view === "month" ? addDays(today, -29) : today;
  const list = useInvoices(view === "unpaid" ? "unpaid=1" : `from=${from}&to=${today}`);
  const items = list.data;
  const due = items?.reduce((n, i) => n + i.due, 0) ?? 0;
  const paid = items?.reduce((n, i) => n + i.paid, 0) ?? 0;

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold lg:text-3xl">{tx("الحسابات", "Accounts")}</h1>
          <p className="text-ink-2">
            {items && (view === "unpaid" ? tx(`المتبقي على المرضى ${f.money(due)}`, `Patients owe ${f.money(due)}`) : tx(`دُفع منها ${f.money(paid)}، والمتبقي ${f.money(due)}`, `${f.money(paid)} paid, ${f.money(due)} left`))}
          </p>
        </div>
        <Choice
          hideLabel
          wrap
          label={tx("أي فواتير", "Which bills")}
          value={view}
          onChange={setView}
          options={[
            { value: "unpaid", label: tx("غير مدفوعة", "Unpaid") },
            { value: "today", label: tx("اليوم", "Today") },
            { value: "week", label: tx("7 أيام", "7 days") },
            { value: "month", label: tx("30 يومًا", "30 days") }
          ]}
        />
      </header>
      <section className="overflow-hidden rounded-carton bg-carton">
        {list.isError ? (
          <p className="p-6 text-red">{problemText(list.error, tx)}</p>
        ) : !items ? (
          <Loading rows={7} />
        ) : items.length === 0 ? (
          <Empty title={view === "unpaid" ? tx("كل الفواتير مدفوعة.", "Every bill is paid.") : tx("لا توجد فواتير في هذه الفترة.", "No bills in this period.")} />
        ) : (
          <ul>
            {items.map((i) => (
              <BillRow key={i.id} bill={i} onOpen={() => setOpen(i.id)} />
            ))}
          </ul>
        )}
      </section>
      {open && <InvoiceDialog id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function BillRow({ bill: i, onOpen }: { bill: Invoice; onOpen: () => void }) {
  const { tx, lang, name } = useLang();
  const f = useFormat();
  return (
    <li className="border-b border-line last:border-b-0">
      <button type="button" onClick={onOpen} className="grid w-full grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 px-4 py-3 text-start hover:bg-ground/60 sm:px-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(0,1.2fr)_8rem_9rem]">
        <span className="min-w-0">
          <span className="flex items-center gap-2">
            <span className="truncate font-medium">{name(i.patient)}</span>
            <FileBlock no={i.patient.fileNo} />
          </span>
          <span className="text-sm text-ink-3">
            {tx("فاتورة", "Bill")} {i.invoiceNo}{f.sep}{f.date(i.createdAt)}
          </span>
        </span>
        <span className="truncate text-ink-2 max-lg:hidden">{i.lines.map((l) => (lang === "ar" ? l.label : l.labelEn || l.label)).join(f.sep)}</span>
        <Money halalas={i.total} className="text-end text-ink-2 max-lg:hidden" />
        <span className="text-end">{i.due > 0 ? <span className="font-medium text-red">{tx("متبقي", "Owes")} <Money halalas={i.due} /></span> : <span className="text-ink-2">{tx("مدفوعة", "Paid")}<Money halalas={i.total} className="ms-1.5 lg:hidden" /></span>}</span>
      </button>
    </li>
  );
}

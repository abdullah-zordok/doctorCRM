import { CalendarRange, CircleCheckBig, ReceiptText, Search, Wallet } from "lucide-react";
import { useState } from "react";
import { foldName, latinDigits } from "../../shared/text.js";
import { addDays, dayOf } from "../../shared/time.js";
import type { Invoice } from "../../shared/types.js";
import { useInvoices, useToday } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { arCount, METHOD, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { InvoiceDialog, PaidTag } from "../parts/invoice.js";
import { BigMoney, Button, Card, cx, Empty, FileNo, Loading, Money, PageHead, PersonLine, Stat, Stats, table as t, Tabs } from "../ui/kit.js";

type View = "unpaid" | "today" | "week" | "month";
const sum = (list: Invoice[] | undefined, key: "due" | "paid" | "total") => list?.reduce((n, i) => n + i[key], 0) ?? 0;

export default function AccountsPage() {
  const { tx } = useLang();
  const f = useFormat();
  const [view, setView] = useState<View>("unpaid");
  const [q, setQ] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const today = dayOf(new Date());
  const since = (days: number) => `from=${addDays(today, -days)}&to=${today}`;
  const range: Record<View, string> = { unpaid: "unpaid=1", today: since(0), week: since(6), month: since(29) };
  const list = useInvoices(range[view]);
  const unpaid = useInvoices(range.unpaid).data;
  const ofToday = useInvoices(range.today).data;
  const month = useInvoices(range.month).data;
  const day = useToday().data;
  const taken = day?.collected.reduce((n, c) => n + c.amount, 0) ?? 0;
  const bills = (n: number) => tx(arCount(n, "فاتورة واحدة", "فاتورتان", "فواتير", "فاتورة"), `${n} bills`);

  const words = foldName(latinDigits(q)).split(" ").filter(Boolean);
  const items = list.data?.filter((i) => {
    const text = `${foldName(`${i.patient.nameAr} ${i.patient.nameEn}`)} ${i.patient.fileNo} ${i.invoiceNo}`;
    return words.every((w) => text.includes(w));
  });

  return (
    <div className="flex flex-col gap-5">
      <PageHead title={tx("الحسابات", "Accounts")} sub={tx("الفواتير وما دُفع منها وما بقي", "Bills, what was paid and what is left")} />
      <Stats>
        <Stat icon={Wallet} tone="red" label={tx("المتبقي على المرضى", "Patients owe")} value={<BigMoney halalas={sum(unpaid, "due")} />} note={unpaid && bills(unpaid.length)} />
        <Stat icon={CircleCheckBig} tone="done" label={tx("المحصّل اليوم", "Taken today")} value={<BigMoney halalas={taken} />} note={day && (day.collected.map((c) => f.pair(METHOD[c.method])).join(f.sep) || tx("لا شيء بعد", "Nothing yet"))} />
        <Stat icon={ReceiptText} tone="brand" label={tx("فواتير اليوم", "Today's bills")} value={<BigMoney halalas={sum(ofToday, "total")} />} note={ofToday && bills(ofToday.length)} />
        <Stat icon={CalendarRange} tone="desk" label={tx("فواتير آخر 30 يومًا", "Bills in 30 days")} value={<BigMoney halalas={sum(month, "total")} />} note={month && tx(`دُفع منها ${f.money(sum(month, "paid"))}`, `${f.money(sum(month, "paid"))} paid`)} />
      </Stats>

      <Card flush className="overflow-hidden">
        <div className="flex flex-wrap items-center justify-between gap-x-6 border-b border-line @max-3xl:pb-4">
          <Tabs
            label={tx("أي فواتير", "Which bills")}
            value={view}
            onChange={setView}
            className="self-end border-b-0 pt-1"
            options={[
              { value: "unpaid", label: tx("غير مدفوعة", "Unpaid") },
              { value: "today", label: tx("اليوم", "Today") },
              { value: "week", label: tx("7 أيام", "7 days") },
              { value: "month", label: tx("30 يومًا", "30 days") }
            ]}
          />
          <label className="relative w-full @max-3xl:mx-4 @max-3xl:mt-3 @3xl:my-2.5 @3xl:me-6 @3xl:w-80">
            <span className="sr-only">{tx("ابحث باسم المريض أو رقم الفاتورة", "Search by patient or bill number")}</span>
            <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4.5 -translate-y-1/2 text-ink-3" aria-hidden />
            <input type="search" className="field !ps-10.5" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx("اسم المريض أو رقم الفاتورة", "Patient or bill number")} />
          </label>
        </div>
        {list.isError ? (
          <p className="p-6 text-red-ink">{problemText(list.error, tx)}</p>
        ) : !items ? (
          <Loading rows={8} />
        ) : items.length === 0 ? (
          <Empty icon={ReceiptText} title={q ? tx("لا توجد فاتورة بهذا الاسم أو الرقم.", "No bill with this name or number.") : view === "unpaid" ? tx("كل الفواتير مدفوعة.", "Every bill is paid.") : tx("لا توجد فواتير في هذه الفترة.", "No bills in this period.")} />
        ) : (
          <table className={t.table}>
            <thead className={t.head}>
              <tr>
                <th scope="col" className={cx(t.th, "w-28")}>{tx("الفاتورة", "Bill")}</th>
                <th scope="col" className={cx(t.th, "w-[26%]")}>{tx("المريض", "Patient")}</th>
                <th scope="col" className={t.th}>{tx("التاريخ", "Date")}</th>
                <th scope="col" className={t.th}>{tx("الخدمة", "For")}</th>
                <th scope="col" className={t.th}>{tx("الإجمالي", "Total")}</th>
                <th scope="col" className={cx(t.th, "@max-5xl:hidden")}>{tx("المدفوع", "Paid")}</th>
                <th scope="col" className={t.th}>{tx("المتبقي", "Left")}</th>
                <th scope="col" className={t.th}>{tx("الحالة", "Status")}</th>
                <th scope="col" className={cx(t.th, "w-32")}>
                  <span className="sr-only">{tx("الإجراء", "Action")}</span>
                </th>
              </tr>
            </thead>
            <tbody className={t.body}>
              {items.map((i) => (
                <BillRow key={i.id} bill={i} onOpen={() => setOpen(i.id)} />
              ))}
            </tbody>
          </table>
        )}
      </Card>
      {open && <InvoiceDialog id={open} onClose={() => setOpen(null)} />}
    </div>
  );
}

function BillRow({ bill: i, onOpen }: { bill: Invoice; onOpen: () => void }) {
  const { tx, lang } = useLang();
  const f = useFormat();
  return (
    <tr className={t.row}>
      <td className={cx(t.td, t.wide, "font-medium")}>{i.invoiceNo}</td>
      <td className={t.td}>
        <button type="button" onClick={onOpen} className={cx(t.open, "block w-full min-w-0")}>
          <PersonLine patient={i.patient}>
            <span className="@max-3xl:hidden">
              <FileNo no={i.patient.fileNo} />
            </span>
            <span className="@3xl:hidden">
              {tx("فاتورة", "Bill")} {i.invoiceNo}{f.sep}{f.date(i.createdAt)}
            </span>
          </PersonLine>
        </button>
      </td>
      <td className={cx(t.td, t.wide, "whitespace-nowrap text-ink-2")}>{f.date(i.createdAt)}</td>
      <td className={cx(t.td, t.wide, "text-ink-2")}>{i.lines.map((l) => (lang === "ar" ? l.label : l.labelEn || l.label)).join(f.sep)}</td>
      <td className={cx(t.td, t.wide)}>
        <Money halalas={i.total} />
      </td>
      <td className={cx(t.td, "text-ink-2 @max-5xl:hidden")}>
        <Money halalas={i.paid} />
      </td>
      <td className={cx(t.td, t.wide)}>
        <Money halalas={i.due} className={i.due > 0 ? "font-semibold text-red-ink" : "text-ink-2"} />
      </td>
      <td className={cx(t.td, t.wide)}>
        <PaidTag bill={i} />
      </td>
      <td className={cx(t.td, "text-end")}>
        <span className="flex flex-col items-end gap-1">
          <span className="text-sm font-medium @3xl:hidden">{i.due > 0 ? <Money halalas={i.due} className="text-red-ink" /> : <Money halalas={i.total} />}</span>
          <Button size="sm" look={i.due > 0 ? "soft" : "line"} className="relative z-10" onClick={onOpen}>
            {i.due > 0 ? tx("تحصيل", "Collect") : tx("عرض", "View")}
          </Button>
        </span>
      </td>
    </tr>
  );
}

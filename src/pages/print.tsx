import { Printer } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { useParams } from "react-router-dom";
import { dayOf } from "../../shared/time.js";
import { displayPhone } from "../../shared/text.js";
import type { PatientBrief } from "../../shared/types.js";
import { useInvoice, useRx } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { METHOD, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { steady } from "../parts/rx-line.js";
import { Button, Loading, Ltr, Money } from "../ui/kit.js";
import { Mark } from "../ui/logo.js";

/** An A5 sheet, printed by the browser so Arabic is always joined correctly. */
function Sheet({ title, no, date, patient, children, foot }: { title: string; no: number; date: string; patient: PatientBrief; children: ReactNode; foot?: ReactNode }) {
  const { tx, lang, name } = useLang();
  const f = useFormat();
  const { clinic } = useSession();
  useEffect(() => {
    const old = document.title;
    document.title = `${title} ${no}`;
    return () => {
      document.title = old;
    };
  }, [title, no]);
  return (
    <div className="min-h-dvh py-6 print:min-h-0 print:py-0">
      <div className="no-print mx-auto mb-4 flex max-w-[148mm] justify-between gap-3 px-3">
        <p className="self-center text-ink-2">{tx("مقاس الورق A5", "Paper size A5")}</p>
        <Button look="main" onClick={() => window.print()}>
          <Printer className="size-4.5" aria-hidden />
          {tx("طباعة أو حفظ PDF", "Print or save as PDF")}
        </Button>
      </div>
      <article className="mx-auto flex min-h-[190mm] w-full max-w-[148mm] flex-col bg-white p-[9mm] shadow-lift print:min-h-[188mm] print:max-w-none print:p-0 print:shadow-none">
        <header className="flex items-start justify-between gap-4 border-b-2 border-green pb-4">
          <div>
            <p className="text-xl leading-tight font-bold text-green">{name(clinic)}</p>
            <p className="text-sm">{lang === "ar" ? clinic.specialtyAr : clinic.specialtyEn}</p>
            <p className="text-sm text-ink-2">
              {lang === "ar" ? clinic.addressAr : clinic.addressEn}
              {clinic.phone && <>{f.sep}<Ltr>{clinic.phone}</Ltr></>}
            </p>
          </div>
          <span className="grid size-12 shrink-0 place-items-center rounded-carton bg-green [print-color-adjust:exact]">
            <Mark className="size-9" />
          </span>
        </header>
        <div className="flex items-baseline justify-between py-4">
          <h1 className="text-2xl font-semibold">
            {title} <span className="font-normal text-ink-2">{no}</span>
          </h1>
          <p className="text-end text-sm">
            {f.date(date)}
            <br />
            {f.hijri(dayOf(date))}
          </p>
        </div>
        <dl className="mb-5 grid grid-cols-2 gap-x-6 gap-y-1 rounded-carton border border-line-2 px-4 py-3 text-sm">
          <p>
            <dt className="inline text-ink-3">{tx("المريض", "Patient")}: </dt>
            <dd className="inline font-semibold">{name(patient)}</dd>
          </p>
          <p>
            <dt className="inline text-ink-3">{tx("رقم الملف", "File")}: </dt>
            <dd className="inline font-semibold">{patient.fileNo}</dd>
          </p>
          <p>
            <dt className="inline text-ink-3">{tx("العمر", "Age")}: </dt>
            <dd className="inline">
              {f.age(patient.birthDate)}{f.sep}{f.gender(patient.gender)}
            </dd>
          </p>
          <p>
            <dt className="inline text-ink-3">{tx("الجوال", "Mobile")}: </dt>
            <dd className="inline">
              <Ltr>{displayPhone(patient.phone)}</Ltr>
            </dd>
          </p>
        </dl>
        <div className="flex-1">{children}</div>
        {foot}
        {clinic.isDemo && <p className="mt-5 border-t border-line pt-3 text-center text-xs text-ink-2">{tx("نموذج تجريبي ببيانات وهمية، لا يُستخدم للعلاج أو المحاسبة", "Demo sheet with made-up data, not for treatment or accounting")}</p>}
      </article>
    </div>
  );
}

const Wait = ({ error }: { error: unknown }) => {
  const { tx } = useLang();
  return <div className="mx-auto max-w-[148mm] p-6">{error ? <p className="text-red">{problemText(error, tx)}</p> : <Loading rows={8} />}</div>;
};

export function PrintRx() {
  const { id = "" } = useParams();
  const { tx, name } = useLang();
  const f = useFormat();
  const rx = useRx(id);
  if (!rx.data) return <Wait error={rx.error} />;
  const { rx: r, doctor, patient } = rx.data;
  return (
    <Sheet
      title={tx("وصفة طبية", "Prescription")}
      no={r.rxNo ?? 0}
      date={r.issuedAt ?? new Date().toISOString()}
      patient={patient}
      foot={
        <footer className="mt-8 flex items-end justify-between gap-6 text-sm">
          <p>
            <span className="block font-semibold">{name(doctor)}</span>
            {doctor.licenseNo && (
              <span className="text-ink-2">
                {tx("رقم الترخيص", "Licence")} <Ltr>{doctor.licenseNo}</Ltr>
              </span>
            )}
          </p>
          <p className="w-44 border-t border-ink pt-1 text-center text-ink-2">{tx("التوقيع والختم", "Signature and stamp")}</p>
        </footer>
      }
    >
      {r.voidedAt && <p className="mb-4 rounded-carton border-2 border-red px-4 py-2 text-lg font-bold text-red">{tx("وصفة ملغاة", "Cancelled prescription")}: {r.voidReason}</p>}
      {patient.allergies.length > 0 && (
        <p className="mb-4 font-semibold text-red">
          {tx("حساسية من", "Allergic to")}: {patient.allergies.map(f.allergy).join(f.sep)}
        </p>
      )}
      <ol className="flex flex-col">
        {r.items.map((i, n) => (
          <li key={n} className="flex gap-3 border-b border-line py-3 break-inside-avoid">
            <span className="font-semibold text-ink-3">{n + 1}</span>
            <div>
              <p className="text-lg leading-snug font-semibold">
                <bdi>{i.drug}</bdi> <span className="font-normal">{steady(i.form)}</span>
              </p>
              <p>{[i.dose, i.times, i.days].filter(Boolean).join(f.sep)}</p>
              {i.note && <p className="text-ink-2">{i.note}</p>}
            </div>
          </li>
        ))}
      </ol>
      {r.advice && <p className="mt-4">{r.advice}</p>}
    </Sheet>
  );
}

export function PrintReceipt() {
  const { id = "" } = useParams();
  const { tx, lang } = useLang();
  const f = useFormat();
  const invoice = useInvoice(id);
  if (!invoice.data) return <Wait error={invoice.error} />;
  const i = invoice.data;
  const row = "flex justify-between gap-4 py-1.5";
  const kept = i.payments.filter((p) => !p.voidedAt);
  return (
    <Sheet title={tx("إيصال", "Receipt")} no={i.invoiceNo} date={kept.at(-1)?.createdAt ?? i.createdAt} patient={i.patient}>
      {i.lines.map((l, n) => (
        <p key={n} className={row}>
          <span>{lang === "ar" ? l.label : l.labelEn || l.label}</span>
          <Money halalas={l.amount} />
        </p>
      ))}
      {i.discount > 0 && (
        <p className={row}>
          <span>{tx("خصم", "Discount")}</span>
          <span>
            −<Money halalas={i.discount} />
          </span>
        </p>
      )}
      {i.vatPayer !== "none" && (
        <p className={row}>
          <span>{i.vatPayer === "state" ? tx("ضريبة 15%، تتحملها الدولة عن المواطن", "VAT 15%, borne by the state for citizens") : tx("ضريبة 15%", "VAT 15%")}</span>
          <Money halalas={i.vat} />
        </p>
      )}
      <p className={`${row} mt-1 border-t-2 border-green pt-3 text-xl font-semibold`}>
        <span>{tx("على المريض", "Patient pays")}</span>
        <Money halalas={i.total} />
      </p>
      <div className="mt-6">
        {kept.map((p) => (
          <p key={p.id} className={row}>
            <span>
              {tx("استلمنا", "Received")}{f.sep}{f.pair(METHOD[p.method])}{f.sep}{f.date(p.createdAt)} {f.time(p.createdAt)}
            </span>
            <Money halalas={p.amount} />
          </p>
        ))}
        <p className={`${row} border-t border-line font-semibold`}>
          <span>{i.due > 0 ? tx("المتبقي", "Still to pay") : tx("مدفوع بالكامل", "Paid in full")}</span>
          <Money halalas={i.due > 0 ? i.due : i.paid} />
        </p>
      </div>
    </Sheet>
  );
}

import { ChevronLeft, ChevronRight, Search, UserPlus } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { displayPhone } from "../../shared/text.js";
import { usePatients } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { arCount, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { PatientDialog } from "../parts/patient-form.js";
import { AllergyTag, Button, Empty, FileBlock, Loading, Ltr, Money } from "../ui/kit.js";

export function PatientsPage() {
  const { tx, name } = useLang();
  const f = useFormat();
  const { isDoctor } = useSession();
  const go = useNavigate();
  const [params, setParams] = useSearchParams();
  const q = params.get("q") ?? "";
  const page = Number(params.get("page")) || 1;
  const search = useDeferredValue(q);
  const list = usePatients(search.trim(), page);
  const [adding, setAdding] = useState(false);
  const data = list.data;
  const turn = (to: number) => setParams({ ...(q && { q }), page: String(to) });
  const cols = "lg:grid-cols-[minmax(0,1.7fr)_9rem_8rem_9rem_7rem]";

  return (
    <div className="flex flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-2xl font-semibold lg:text-3xl">{tx("المرضى", "Patients")}</h1>
        <Button look="main" onClick={() => setAdding(true)}>
          <UserPlus className="size-4.5" aria-hidden />
          {tx("مريض جديد", "New patient")}
        </Button>
      </header>
      <div className="relative">
        <Search className="pointer-events-none absolute start-4 top-1/2 size-5 -translate-y-1/2 text-ink-3" aria-hidden />
        <input
          type="search"
          className="field !min-h-13 !ps-12 !text-lg"
          value={q}
          onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
          aria-label={tx("بحث عن مريض", "Find a patient")}
          placeholder={tx("الاسم أو الجوال أو رقم الملف", "Name, mobile or file number")}
        />
      </div>

      <section className="overflow-hidden rounded-carton bg-carton">
        {list.isError && !data ? (
          <p className="p-6 text-red">{problemText(list.error, tx)}</p>
        ) : !data ? (
          <Loading rows={8} />
        ) : data.items.length === 0 ? (
          <Empty title={q ? tx("لا يوجد مريض بهذا الاسم أو الرقم.", "No patient with this name or number.") : tx("لا يوجد مرضى بعد.", "No patients yet.")}>
            <Button look="soft" onClick={() => setAdding(true)}>
              {tx("تسجيل مريض جديد", "Register a new patient")}
            </Button>
          </Empty>
        ) : (
          <>
            <div className={`hidden gap-4 bg-foil px-5 py-2.5 text-sm font-medium text-ink-2 lg:grid ${cols}`} aria-hidden>
              <span>{tx(arCount(data.total, "مريض واحد", "مريضان", "مرضى", "مريضًا"), `${data.total} patients`)}</span>
              <span>{tx("الجوال", "Mobile")}</span>
              <span>{tx("آخر زيارة", "Last visit")}</span>
              <span>{tx("الموعد القادم", "Next booking")}</span>
              <span className="text-end">{tx("المتبقي", "Owes")}</span>
            </div>
            <ul>
              {data.items.map((p) => (
                <li key={p.id} className="border-b border-line last:border-b-0">
                  <Link to={`/patients/${p.id}`} className={`grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-3 hover:bg-ground/60 sm:px-5 ${cols}`}>
                    <span className="min-w-0">
                      <span className="flex items-center gap-2">
                        <span className="truncate font-medium">{name(p)}</span>
                        <FileBlock no={p.fileNo} />
                      </span>
                      <span className="flex flex-wrap items-center gap-2 text-sm text-ink-3">
                        {f.age(p.birthDate)}
                        <AllergyTag allergies={p.allergies} />
                      </span>
                    </span>
                    <span className="text-sm text-ink-2">
                      <Ltr>{displayPhone(p.phone)}</Ltr>
                    </span>
                    <span className="text-sm text-ink-2 max-lg:hidden">{p.lastVisit ? f.date(p.lastVisit) : ""}</span>
                    <span className="text-sm text-ink-2 max-lg:hidden">{p.nextAppointment ? f.date(p.nextAppointment) : ""}</span>
                    <span className="text-end text-sm font-medium max-lg:col-span-2 max-lg:text-start max-lg:empty:hidden">{p.due > 0 ? <><span className="lg:hidden">{tx("متبقي", "Owes")} </span><Money halalas={p.due} /></> : null}</span>
                  </Link>
                </li>
              ))}
            </ul>
            {data.pages > 1 && (
              <nav aria-label={tx("الصفحات", "Pages")} className="flex items-center justify-between border-t border-line px-3 py-2">
                <Button size="sm" look="quiet" disabled={page <= 1} onClick={() => turn(page - 1)}>
                  <ChevronLeft className="flip-rtl size-4" aria-hidden />
                  {tx("السابق", "Previous")}
                </Button>
                <span className="text-sm text-ink-2">{tx(`${data.page} من ${data.pages}`, `${data.page} of ${data.pages}`)}</span>
                <Button size="sm" look="quiet" disabled={page >= data.pages} onClick={() => turn(page + 1)}>
                  {tx("التالي", "Next")}
                  <ChevronRight className="flip-rtl size-4" aria-hidden />
                </Button>
              </nav>
            )}
          </>
        )}
      </section>
      {adding && <PatientDialog typed={q} canSeeMedical={isDoctor} onClose={() => setAdding(false)} onSaved={(p) => void go(`/patients/${p.id}`)} />}
    </div>
  );
}

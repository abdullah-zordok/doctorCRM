import { ChevronLeft, ChevronRight, Search, UserPlus, UsersRound } from "lucide-react";
import { useDeferredValue, useState } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import { displayPhone } from "../../shared/text.js";
import { usePatients } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { arCount, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { useSession } from "../lib/session.js";
import { PatientDialog } from "../parts/patient-form.js";
import { AllergyTag, Button, Card, cx, Empty, FileNo, Loading, Ltr, Money, Nothing, PageHead, PersonLine, table as t } from "../ui/kit.js";

const PAGE = 30;

export function PatientsPage() {
  const { tx } = useLang();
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
  const turn = (to: number) => {
    setParams({ ...(q && { q }), page: String(to) });
    window.scrollTo({ top: 0 });
  };

  return (
    <div className="flex flex-col gap-5">
      <PageHead title={tx("المرضى", "Patients")} sub={data && tx(arCount(data.total, "ملف واحد", "ملفان", "ملفات", "ملفًا"), `${data.total} files`)}>
        <Button look="main" onClick={() => setAdding(true)}>
          <UserPlus className="size-4.5" aria-hidden />
          {tx("مريض جديد", "New patient")}
        </Button>
      </PageHead>

      <Card flush className="overflow-hidden">
        <div className="border-b border-line p-4 sm:px-6 sm:py-5">
          <div className="relative max-w-xl">
            <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4.5 -translate-y-1/2 text-ink-3" aria-hidden />
            <input
              type="search"
              className="field !ps-10.5"
              value={q}
              onChange={(e) => setParams(e.target.value ? { q: e.target.value } : {}, { replace: true })}
              aria-label={tx("بحث عن مريض", "Find a patient")}
              placeholder={tx("ابحث بالاسم أو الجوال أو رقم الملف", "Search by name, mobile or file number")}
            />
          </div>
        </div>
        {list.isError && !data ? (
          <p className="p-6 text-red-ink">{problemText(list.error, tx)}</p>
        ) : !data ? (
          <Loading rows={9} />
        ) : data.items.length === 0 ? (
          <Empty icon={UsersRound} title={q ? tx("لا يوجد مريض بهذا الاسم أو الرقم.", "No patient with this name or number.") : tx("لا يوجد مرضى بعد.", "No patients yet.")}>
            <Button look="soft" onClick={() => setAdding(true)}>
              {tx("تسجيل مريض جديد", "Register a new patient")}
            </Button>
          </Empty>
        ) : (
          <table className={t.table}>
            <thead className={t.head}>
              <tr>
                <th scope="col" className={cx(t.th, "w-[30%]")}>{tx("المريض", "Patient")}</th>
                <th scope="col" className={t.th}>{tx("الجوال", "Mobile")}</th>
                <th scope="col" className={t.th}>{tx("العمر", "Age")}</th>
                <th scope="col" className={cx(t.th, "@max-6xl:hidden")}>{tx("الحساسية", "Allergies")}</th>
                <th scope="col" className={t.th}>{tx("آخر زيارة", "Last visit")}</th>
                <th scope="col" className={t.th}>{tx("الموعد القادم", "Next booking")}</th>
                <th scope="col" className={t.th}>{tx("المتبقي عليه", "Owes")}</th>
                <th scope="col" className={cx(t.th, "w-14")}>
                  <span className="sr-only">{tx("فتح", "Open")}</span>
                </th>
              </tr>
            </thead>
            <tbody className={t.body}>
              {data.items.map((p) => (
                <tr key={p.id} className={t.row}>
                  <td className={t.td}>
                    <Link to={`/patients/${p.id}`} className={cx(t.open, "block")}>
                      <PersonLine patient={p}>
                        <FileNo no={p.fileNo} />
                        <span className="@3xl:hidden">
                          {f.sep}
                          <Ltr>{displayPhone(p.phone)}</Ltr>
                        </span>
                      </PersonLine>
                    </Link>
                    {(p.allergies.length > 0 || p.due > 0) && (
                      <span className={cx("mt-1.5 flex flex-wrap items-center gap-2 ps-13", p.allergies.length ? "@6xl:hidden" : "@3xl:hidden")}>
                        <AllergyTag allergies={p.allergies} />
                        {p.due > 0 && <span className="text-sm font-medium text-red-ink @3xl:hidden">{tx("متبقي", "Owes")} <Money halalas={p.due} /></span>}
                      </span>
                    )}
                  </td>
                  <td className={cx(t.td, t.wide, "text-ink-2")}>
                    <Ltr>{displayPhone(p.phone)}</Ltr>
                  </td>
                  <td className={cx(t.td, t.wide, "whitespace-nowrap text-ink-2")}>
                    {f.age(p.birthDate)}{f.sep}{f.gender(p.gender)}
                  </td>
                  <td className={cx(t.td, "@max-6xl:hidden")}>{p.allergies.length ? <AllergyTag allergies={p.allergies} /> : <Nothing />}</td>
                  <td className={cx(t.td, t.wide, "whitespace-nowrap text-ink-2")}>{p.lastVisit ? f.date(p.lastVisit) : <Nothing />}</td>
                  <td className={cx(t.td, t.wide, "whitespace-nowrap text-ink-2")}>{p.nextAppointment ? f.date(p.nextAppointment) : <Nothing />}</td>
                  <td className={cx(t.td, t.wide)}>{p.due > 0 ? <Money halalas={p.due} className="font-medium text-red-ink" /> : <Nothing />}</td>
                  <td className={cx(t.td, "text-ink-3")}>
                    <ChevronLeft className="ms-auto size-5 ltr:-scale-x-100" aria-hidden />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {data && data.total > 0 && (
          <nav aria-label={tx("الصفحات", "Pages")} className="flex items-center justify-between gap-3 border-t border-line px-4 py-3 sm:px-6">
            <span className="text-sm text-ink-2">
              {tx(`${(data.page - 1) * PAGE + 1} إلى ${(data.page - 1) * PAGE + data.items.length} من ${data.total}`, `${(data.page - 1) * PAGE + 1} to ${(data.page - 1) * PAGE + data.items.length} of ${data.total}`)}
            </span>
            {data.pages > 1 && (
              <span className="flex gap-2">
                <Button size="sm" disabled={page <= 1} onClick={() => turn(page - 1)}>
                  <ChevronLeft className="flip-rtl size-4" aria-hidden />
                  {tx("السابق", "Previous")}
                </Button>
                <Button size="sm" disabled={page >= data.pages} onClick={() => turn(page + 1)}>
                  {tx("التالي", "Next")}
                  <ChevronRight className="flip-rtl size-4" aria-hidden />
                </Button>
              </span>
            )}
          </nav>
        )}
      </Card>
      {adding && <PatientDialog typed={q} canSeeMedical={isDoctor} onClose={() => setAdding(false)} onSaved={(p) => void go(`/patients/${p.id}`)} />}
    </div>
  );
}

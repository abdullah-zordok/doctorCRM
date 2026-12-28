import { Component, lazy, type ReactNode, Suspense } from "react";
import { Navigate, Route, Routes, useLocation } from "react-router-dom";
import { useMe } from "./lib/api.js";
import { problemText } from "./lib/errors.js";
import { useLang } from "./lib/lang.js";
import { SessionContext } from "./lib/session.js";
import { AppointmentsPage } from "./pages/appointments.js";
import { EntryPage } from "./pages/entry.js";
import { PatientPage } from "./pages/patient.js";
import { PatientsPage } from "./pages/patients.js";
import { TodayPage } from "./pages/today.js";
import { Shell } from "./shell.js";
import { Button, Loading } from "./ui/kit.js";

const AccountsPage = lazy(() => import("./pages/accounts.js"));
const VisitPage = lazy(() => import("./pages/visit.js"));
const ReportsPage = lazy(() => import("./pages/reports.js"));
const SettingsPage = lazy(() => import("./pages/settings.js"));
const PrintRx = lazy(() => import("./pages/print.js").then((m) => ({ default: m.PrintRx })));
const PrintReceipt = lazy(() => import("./pages/print.js").then((m) => ({ default: m.PrintReceipt })));

export function App() {
  const me = useMe();
  const { tx } = useLang();
  const { pathname } = useLocation();

  if (me.isPending) return <div className="min-h-dvh bg-ground" aria-busy />;
  if (me.isError) {
    return (
      <main className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center">
        <p className="max-w-[36ch] text-lg">{problemText(me.error, tx)}</p>
        <Button look="main" busy={me.isFetching} onClick={() => void me.refetch()}>
          {tx("حاول مرة ثانية", "Try again")}
        </Button>
      </main>
    );
  }
  if (!me.data) return <EntryPage />;

  const doctor = me.data.user.role === "doctor";
  const doctorPage = (page: ReactNode) => (doctor ? page : <Navigate to="/" replace />);
  return (
    <SessionContext value={me.data}>
      <Crash key={pathname}>
        <Suspense fallback={<Loading rows={6} />}>
          <Routes>
            <Route path="/print/rx/:id" element={doctorPage(<PrintRx />)} />
            <Route path="/print/receipt/:id" element={<PrintReceipt />} />
            <Route element={<Shell />}>
              <Route index element={<TodayPage />} />
              <Route path="/appointments" element={<AppointmentsPage />} />
              <Route path="/patients" element={<PatientsPage />} />
              <Route path="/patients/:id" element={<PatientPage />} />
              <Route path="/visits/:id" element={doctorPage(<VisitPage />)} />
              <Route path="/accounts" element={<AccountsPage />} />
              <Route path="/reports" element={doctorPage(<ReportsPage />)} />
              <Route path="/settings" element={doctorPage(<SettingsPage />)} />
              <Route path="*" element={<Navigate to="/" replace />} />
            </Route>
          </Routes>
        </Suspense>
      </Crash>
    </SessionContext>
  );
}

/** One broken page must not take the whole clinic screen down with it. */
class Crash extends Component<{ children: ReactNode }, { broken: boolean }> {
  override state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  override render() {
    return this.state.broken ? <CrashNote /> : this.props.children;
  }
}

function CrashNote() {
  const { tx } = useLang();
  return (
    <main className="grid min-h-dvh place-content-center justify-items-center gap-4 p-6 text-center">
      <p className="max-w-[40ch] text-lg">{tx("تعذّر فتح هذه الصفحة. بياناتك محفوظة.", "This page could not open. Your data is safe.")}</p>
      <Button look="main" onClick={() => window.location.assign("/")}>
        {tx("الرجوع إلى اليوم", "Back to today")}
      </Button>
    </main>
  );
}

import { CalendarDays, ChartNoAxesColumn, FolderOpen, Languages, LogOut, Menu, MessageCircleQuestion, Pill, ReceiptText, Settings } from "lucide-react";
import { type ReactNode, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import type { Role } from "../shared/flow.js";
import { queryClient, send } from "./lib/api.js";
import { ROLE, useFormat } from "./lib/format.js";
import { useLang } from "./lib/lang.js";
import { useSession } from "./lib/session.js";
import { AssistantPanel } from "./parts/assistant.js";
import { cx, Dialog } from "./ui/kit.js";
import { Mark } from "./ui/logo.js";
import { useToast } from "./ui/toast.js";

type Item = { to: string; icon: typeof Pill; label: string };

function useNav(): Item[] {
  const { tx } = useLang();
  const { isDoctor } = useSession();
  return [
    { to: "/", icon: Pill, label: tx("اليوم", "Today") },
    { to: "/appointments", icon: CalendarDays, label: tx("المواعيد", "Bookings") },
    { to: "/patients", icon: FolderOpen, label: tx("المرضى", "Patients") },
    { to: "/accounts", icon: ReceiptText, label: tx("الحسابات", "Accounts") },
    ...(isDoctor
      ? [
          { to: "/reports", icon: ChartNoAxesColumn, label: tx("التقارير", "Reports") },
          { to: "/settings", icon: Settings, label: tx("الإعدادات", "Settings") }
        ]
      : [])
  ];
}

export function Shell() {
  const { tx, name, lang, setLang } = useLang();
  const f = useFormat();
  const me = useSession();
  const { fail } = useToast();
  const go = useNavigate();
  const { pathname } = useLocation();
  const nav = useNav();
  const [asking, setAsking] = useState(false);
  const [more, setMore] = useState(false);
  const fileOpen = /^\/patients\/([0-9a-f-]{36})$/.exec(pathname)?.[1] ?? null;

  const leave = async () => {
    try {
      await send("POST", "/auth/logout");
      queryClient.clear();
      queryClient.setQueryData(["me"], null);
      go("/", { replace: true });
    } catch (error) {
      fail(error);
    }
  };

  const otherLang = lang === "ar" ? "English" : "العربية";
  const switchLang = () => setLang(lang === "ar" ? "en" : "ar");
  const tabs = nav.slice(0, 4);
  const rest = nav.slice(4);

  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[13.5rem_minmax(0,1fr)]">
      <a href="#page" className="sr-only z-50 rounded-full bg-carton px-5 py-3 focus:not-sr-only focus:fixed focus:start-3 focus:top-3">
        {tx("انتقل إلى المحتوى", "Skip to content")}
      </a>

      <aside className="on-green sticky top-0 hidden h-dvh flex-col bg-green text-white lg:flex">
        <NavLink to="/" className="flex items-center gap-2.5 px-5 pt-6 pb-5">
          <Mark className="size-10" />
          <span className="text-3xl leading-none font-bold">{tx("رِفق", "Rifq")}</span>
        </NavLink>
        <nav aria-label={tx("الأقسام", "Sections")} className="flex flex-col gap-0.5 px-3">
          {nav.map((n) => (
            <NavLink
              key={n.to}
              to={n.to}
              end={n.to === "/"}
              className={({ isActive }) =>
                cx("flex min-h-11 items-center gap-3 rounded-full px-4 font-medium transition-colors", isActive ? "bg-white text-green-deep" : "text-white/90 hover:bg-white/12 hover:text-white")
              }
            >
              <n.icon className="size-5" strokeWidth={1.9} aria-hidden />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <button type="button" onClick={() => setAsking(true)} className="mx-3 mt-5 flex min-h-11 items-center gap-3 rounded-full border border-white/35 px-4 font-medium hover:bg-white/12">
          <MessageCircleQuestion className="size-5" strokeWidth={1.9} aria-hidden />
          {tx("اسأل رِفق", "Ask Rifq")}
        </button>
        <div className="mt-auto flex flex-col gap-0.5 border-t border-white/20 px-3 py-3">
          <div className="px-4 pt-1 pb-2 leading-tight">
            <p className="truncate font-semibold">{name(me.user)}</p>
            <p className="text-sm text-white/80">{f.pair(ROLE[me.user.role])}</p>
          </div>
          <RailButton icon={<Languages className="size-4.5" aria-hidden />} onClick={switchLang} lang={lang === "ar" ? "en" : "ar"}>
            {otherLang}
          </RailButton>
          <RailButton icon={<LogOut className="flip-rtl size-4.5" aria-hidden />} onClick={() => void leave()}>
            {tx("خروج", "Sign out")}
          </RailButton>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="on-green flex items-center justify-between bg-green py-2 ps-4 pe-2 text-white lg:hidden">
          <span className="flex items-center gap-2 text-2xl leading-none font-bold">
            <Mark className="size-8" />
            {tx("رِفق", "Rifq")}
          </span>
          <button type="button" onClick={() => setAsking(true)} className="flex min-h-11 items-center gap-2 rounded-full px-4 font-medium hover:bg-white/12">
            <MessageCircleQuestion className="size-5" aria-hidden />
            {tx("اسأل رِفق", "Ask Rifq")}
          </button>
        </header>
        {me.clinic.isDemo && <DemoBar />}
        <main id="page" tabIndex={-1} className="mx-auto w-full max-w-[86rem] flex-1 px-4 pt-5 pb-28 outline-none sm:px-6 lg:px-8 lg:pt-7 lg:pb-12">
          <Outlet />
        </main>
      </div>

      <nav aria-label={tx("الأقسام", "Sections")} className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-carton pb-[env(safe-area-inset-bottom)] lg:hidden">
        {tabs.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === "/"} className={({ isActive }) => cx("flex min-h-15 flex-col items-center justify-center gap-0.5 text-xs font-medium", isActive ? "text-green" : "text-ink-2")}>
            {({ isActive }) => (
              <>
                <span className={cx("grid h-7 w-12 place-items-center rounded-full transition-colors", isActive && "bg-green text-white")}>
                  <n.icon className="size-5" strokeWidth={1.9} aria-hidden />
                </span>
                {n.label}
              </>
            )}
          </NavLink>
        ))}
        <button type="button" onClick={() => setMore(true)} className="flex min-h-15 flex-col items-center justify-center gap-0.5 text-xs font-medium text-ink-2">
          <span className="grid h-7 w-12 place-items-center">
            <Menu className="size-5" strokeWidth={1.9} aria-hidden />
          </span>
          {tx("المزيد", "More")}
        </button>
      </nav>

      {more && (
        <Dialog title={name(me.user)} onClose={() => setMore(false)}>
          <div className="-m-2 flex flex-col">
            {rest.map((n) => (
              <NavLink key={n.to} to={n.to} onClick={() => setMore(false)} className="flex min-h-12 items-center gap-3 rounded-field px-3 font-medium hover:bg-ground">
                <n.icon className="size-5 text-green" aria-hidden />
                {n.label}
              </NavLink>
            ))}
            <button type="button" lang={lang === "ar" ? "en" : "ar"} onClick={switchLang} className="flex min-h-12 items-center gap-3 rounded-field px-3 text-start font-medium hover:bg-ground">
              <Languages className="size-5 text-green" aria-hidden />
              {otherLang}
            </button>
            <button type="button" onClick={() => void leave()} className="flex min-h-12 items-center gap-3 rounded-field px-3 text-start font-medium hover:bg-ground">
              <LogOut className="flip-rtl size-5 text-green" aria-hidden />
              {tx("خروج", "Sign out")}
            </button>
          </div>
        </Dialog>
      )}
      {asking && <AssistantPanel patientId={fileOpen} onClose={() => setAsking(false)} />}
    </div>
  );
}

function RailButton({ icon, onClick, lang, children }: { icon: ReactNode; onClick: () => void; lang?: string; children: ReactNode }) {
  return (
    <button type="button" lang={lang} onClick={onClick} className="flex min-h-10 items-center gap-3 rounded-full px-4 text-sm text-white/90 hover:bg-white/12 hover:text-white">
      {icon}
      {children}
    </button>
  );
}

/** The demo has two sides. This bar walks from one to the other without signing in again. */
function DemoBar() {
  const { tx } = useLang();
  const f = useFormat();
  const me = useSession();
  const { fail } = useToast();
  const go = useNavigate();
  const [busy, setBusy] = useState(false);
  const change = async (role: Role) => {
    if (role === me.user.role || busy) return;
    setBusy(true);
    try {
      await send("POST", "/demo/switch", { role });
      go("/");
      await queryClient.resetQueries();
    } catch (error) {
      fail(error);
    } finally {
      setBusy(false);
    }
  };
  return (
    <div className="flex items-center justify-between gap-x-4 border-b border-line bg-carton px-4 py-1.5 text-sm sm:px-6 lg:px-8">
      <p className="text-ink-2">
        {tx("تجربة بمرضى وهميين", "Demo, made-up patients")}
        <span className="max-sm:hidden">{tx("، خاصة بك وتُمسح بعد 24 ساعة", ", private to you and deleted after 24 hours")}</span>
      </p>
      <div role="group" aria-label={tx("شاهد النظام بعين", "See it as")} className="flex shrink-0 rounded-full bg-ground p-0.5">
        {(["doctor", "reception"] as const).map((role) => (
          <button
            key={role}
            type="button"
            disabled={busy}
            aria-pressed={role === me.user.role}
            onClick={() => void change(role)}
            className={cx("min-h-8 rounded-full px-3.5 font-medium transition-colors", role === me.user.role ? "bg-green text-white" : "text-ink-2 hover:text-ink")}
          >
            {f.pair(ROLE[role])}
          </button>
        ))}
      </div>
    </div>
  );
}

import { CalendarDays, ChartNoAxesColumn, House, Languages, LogOut, Menu, ReceiptText, Search, Settings, Sparkles, UsersRound } from "lucide-react";
import { useDeferredValue, useId, useState } from "react";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router-dom";
import type { Role } from "../shared/flow.js";
import { displayPhone } from "../shared/text.js";
import { queryClient, send, usePatients } from "./lib/api.js";
import { ROLE, useFormat } from "./lib/format.js";
import { useLang } from "./lib/lang.js";
import { useSession } from "./lib/session.js";
import { AssistantPanel } from "./parts/assistant.js";
import { Avatar, Button, buttonClass, cx, Dialog, Ltr, PersonLine } from "./ui/kit.js";
import { Mark } from "./ui/logo.js";
import { useToast } from "./ui/toast.js";

type Item = { to: string; icon: typeof House; label: string };

function useNav(): Item[] {
  const { tx } = useLang();
  const { isDoctor } = useSession();
  return [
    { to: "/", icon: House, label: tx("اليوم", "Today") },
    { to: "/appointments", icon: CalendarDays, label: tx("المواعيد", "Bookings") },
    { to: "/patients", icon: UsersRound, label: tx("المرضى", "Patients") },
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
  const sheetRow = "flex min-h-12 items-center gap-3 rounded-field px-3 text-start font-medium hover:bg-ground";

  return (
    <div className="lg:grid lg:min-h-dvh lg:grid-cols-[16rem_minmax(0,1fr)]">
      <a href="#page" className="sr-only z-50 rounded-field bg-card px-5 py-3 shadow-lift focus:not-sr-only focus:fixed focus:start-3 focus:top-3">
        {tx("انتقل إلى المحتوى", "Skip to content")}
      </a>

      <aside className="sticky top-0 hidden h-dvh flex-col gap-6 border-e border-line bg-card px-4 pb-4 lg:flex">
        <NavLink to="/" className="flex h-18 items-center gap-2.5 px-2">
          <Mark className="size-9" />
          <span className="text-2xl leading-none font-bold rtl:pb-1">{tx("رِفق", "Rifq")}</span>
        </NavLink>
        <nav aria-label={tx("الأقسام", "Sections")} className="flex flex-col gap-1">
          {nav.map((n) => (
            <NavLink key={n.to} to={n.to} end={n.to === "/"} className={({ isActive }) => cx("flex min-h-11.5 items-center gap-3 rounded-field px-3.5 font-medium transition-colors", isActive ? "bg-brand-soft text-brand-ink" : "text-ink-2 hover:bg-ground hover:text-ink")}>
              <n.icon className="size-5" strokeWidth={1.8} aria-hidden />
              {n.label}
            </NavLink>
          ))}
        </nav>
        <div className="mt-auto flex flex-col gap-3">
          <button type="button" onClick={() => setAsking(true)} className="flex min-h-11.5 items-center gap-3 rounded-field bg-brand-soft px-3.5 font-medium text-brand-ink transition-colors hover:bg-[#dfe9ff]">
            <Sparkles className="size-5" strokeWidth={1.8} aria-hidden />
            {tx("اسأل رِفق", "Ask Rifq")}
          </button>
          <div className="flex items-center gap-2.5 rounded-card border border-line py-3 ps-2.5 pe-1">
            <Avatar id={me.user.id} name={name(me.user)} />
            <div className="min-w-0 flex-1 leading-tight">
              <p className="text-sm leading-snug font-semibold">{name(me.user)}</p>
              <p className="text-xs text-ink-3">{f.pair(ROLE[me.user.role])}</p>
            </div>
            <button type="button" onClick={() => void leave()} title={tx("خروج", "Sign out")} aria-label={tx("خروج", "Sign out")} className={buttonClass({ look: "quiet", size: "icon-sm" })}>
              <LogOut className="flip-rtl size-4.5" aria-hidden />
            </button>
          </div>
        </div>
      </aside>

      <div className="flex min-w-0 flex-col">
        <header className="sticky top-0 z-30 flex h-16 items-center gap-3 border-b border-line bg-card px-4 sm:px-6 lg:h-18 lg:px-8">
          <span className="flex items-center gap-2 text-xl leading-none font-bold lg:hidden">
            <Mark className="size-8" />
            <span className="rtl:pb-1">{tx("رِفق", "Rifq")}</span>
          </span>
          <PatientSearch key={pathname} />
          <div className="ms-auto flex items-center gap-2">
            {me.clinic.isDemo && <DemoSwitch />}
            <Button look="soft" size="icon" aria-label={tx("اسأل رِفق", "Ask Rifq")} onClick={() => setAsking(true)} className="lg:hidden">
              <Sparkles className="size-5" aria-hidden />
            </Button>
            <Button look="quiet" lang={lang === "ar" ? "en" : "ar"} onClick={switchLang} className="max-lg:hidden">
              <Languages className="size-4.5" aria-hidden />
              {otherLang}
            </Button>
          </div>
        </header>
        <main id="page" tabIndex={-1} className="mx-auto w-full max-w-[108rem] flex-1 px-4 pt-5 pb-28 outline-none sm:px-6 lg:px-8 lg:pt-7 lg:pb-8">
          <Outlet />
        </main>
      </div>

      <nav aria-label={tx("الأقسام", "Sections")} className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t border-line bg-card pb-[env(safe-area-inset-bottom)] lg:hidden">
        {tabs.map((n) => (
          <NavLink key={n.to} to={n.to} end={n.to === "/"} className={({ isActive }) => cx("flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium", isActive ? "text-brand-ink" : "text-ink-2")}>
            <n.icon className="size-5.5" strokeWidth={1.8} aria-hidden />
            {n.label}
          </NavLink>
        ))}
        <button type="button" onClick={() => setMore(true)} className="flex min-h-16 flex-col items-center justify-center gap-1 text-xs font-medium text-ink-2">
          <Menu className="size-5.5" strokeWidth={1.8} aria-hidden />
          {tx("المزيد", "More")}
        </button>
      </nav>

      {more && (
        <Dialog title={name(me.user)} onClose={() => setMore(false)}>
          <div className="-m-2 flex flex-col">
            {rest.map((n) => (
              <NavLink key={n.to} to={n.to} onClick={() => setMore(false)} className={sheetRow}>
                <n.icon className="size-5 text-brand" aria-hidden />
                {n.label}
              </NavLink>
            ))}
            <button type="button" lang={lang === "ar" ? "en" : "ar"} onClick={switchLang} className={sheetRow}>
              <Languages className="size-5 text-brand" aria-hidden />
              {otherLang}
            </button>
            <button type="button" onClick={() => void leave()} className={sheetRow}>
              <LogOut className="flip-rtl size-5 text-brand" aria-hidden />
              {tx("خروج", "Sign out")}
            </button>
          </div>
        </Dialog>
      )}
      {asking && <AssistantPanel patientId={fileOpen} onClose={() => setAsking(false)} />}
    </div>
  );
}

/** Finds a file from any page: type, then press Enter or pick with the arrows. */
function PatientSearch() {
  const { tx } = useLang();
  const go = useNavigate();
  const { pathname } = useLocation();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(0);
  const list = useId();
  const search = useDeferredValue(q.trim());
  const found = usePatients(search, 1, search !== "");
  const items = search && open ? (found.data?.items.slice(0, 6) ?? []) : [];
  if (pathname === "/patients") return null;
  return (
    <div
      className="relative w-full max-w-md max-lg:hidden"
      onBlur={(e) => {
        if (!e.currentTarget.contains(e.relatedTarget)) setOpen(false);
      }}
    >
      <Search className="pointer-events-none absolute start-3.5 top-1/2 size-4.5 -translate-y-1/2 text-ink-3" aria-hidden />
      <input
        type="search"
        role="combobox"
        aria-expanded={items.length > 0}
        aria-controls={list}
        aria-autocomplete="list"
        aria-activedescendant={items[active] ? `${list}-${active}` : undefined}
        aria-label={tx("ابحث عن ملف مريض", "Find a patient file")}
        placeholder={tx("ابحث بالاسم أو الجوال أو رقم الملف", "Search by name, mobile or file number")}
        autoComplete="off"
        className="field !bg-ground !ps-10.5"
        value={q}
        onFocus={() => setOpen(true)}
        onChange={(e) => {
          setQ(e.target.value);
          setOpen(true);
          setActive(0);
        }}
        onKeyDown={(e) => {
          if (e.key === "Escape") setOpen(false);
          if (items.length === 0) return;
          if (e.key === "ArrowDown" || e.key === "ArrowUp") {
            e.preventDefault();
            setActive((n) => (n + (e.key === "ArrowDown" ? 1 : items.length - 1)) % items.length);
          } else if (e.key === "Enter" && items[active]) void go(`/patients/${items[active].id}`);
        }}
      />
      {open && search && found.data && (
        <div className="absolute inset-x-0 top-full z-40 mt-2 overflow-hidden rounded-card border border-line bg-card p-1.5 shadow-lift">
          {items.length === 0 && <p className="px-3 py-3 text-ink-2">{tx("لا يوجد مريض بهذا الاسم أو الرقم.", "No patient with this name or number.")}</p>}
          <ul id={list} role="listbox" aria-label={tx("المرضى", "Patients")}>
            {items.map((p, i) => (
              <li
                key={p.id}
                id={`${list}-${i}`}
                role="option"
                aria-selected={i === active}
                onPointerMove={() => setActive(i)}
                onPointerDown={(e) => e.preventDefault()}
                onClick={() => void go(`/patients/${p.id}`)}
                className={cx("flex cursor-pointer items-center justify-between gap-3 rounded-field px-3 py-2", i === active && "bg-brand-soft")}
              >
                <PersonLine patient={p} />
                <Ltr className="text-sm text-ink-2">{displayPhone(p.phone)}</Ltr>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}

/** The demo has two sides. This walks from one to the other without signing in again. */
function DemoSwitch() {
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
    <div className="flex items-center gap-3">
      <p className="text-end text-sm leading-tight text-ink-3 max-xl:hidden">{tx("نسخة تجريبية بمرضى وهميين، تُمسح بعد 24 ساعة", "Demo with made-up patients, deleted after 24 hours")}</p>
      <div role="group" aria-label={tx("شاهد النظام بعين", "See it as")} className="flex shrink-0 rounded-field bg-mute p-1">
        {(["doctor", "reception"] as const).map((role) => (
          <button
            key={role}
            type="button"
            disabled={busy}
            aria-pressed={role === me.user.role}
            onClick={() => void change(role)}
            className={cx("min-h-9 rounded-[7px] px-3.5 text-sm font-medium transition-colors", role === me.user.role ? "bg-card text-brand-ink shadow-card" : "text-ink-2 hover:text-ink")}
          >
            {f.pair(ROLE[role])}
          </button>
        ))}
      </div>
    </div>
  );
}

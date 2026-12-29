import { ArrowLeft, CalendarCheck, FileText, LoaderCircle, Languages, ShieldAlert, Stethoscope, UsersRound, Wallet } from "lucide-react";
import { type FormEvent, useState } from "react";
import type { Role } from "../../shared/flow.js";
import { queryClient, send } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { useLang } from "../lib/lang.js";
import { Button, cx, Field, IconDisc } from "../ui/kit.js";
import { Mark } from "../ui/logo.js";

export function EntryPage() {
  const { tx, lang, setLang } = useLang();
  const [opening, setOpening] = useState<Role | null>(null);
  const [error, setError] = useState<unknown>(null);

  const open = async (role: Role) => {
    setOpening(role);
    setError(null);
    try {
      await send("POST", "/demo", { role });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    } catch (problem) {
      setError(problem);
      setOpening(null);
    }
  };

  const doors: { role: Role; icon: typeof Stethoscope; title: string; text: string }[] = [
    { role: "doctor", icon: Stethoscope, title: tx("ادخل كطبيب", "Enter as the doctor"), text: tx("ترى التالي، وتكتب الزيارة والوصفة", "See who is next, write the visit and prescription") },
    { role: "reception", icon: UsersRound, title: tx("ادخل كموظف استقبال", "Enter as reception"), text: tx("تحجز، وتستقبل المرضى، وتحصّل الدفع", "Book, receive patients and take payments") }
  ];
  const does = [
    { icon: CalendarCheck, text: tx("الحجز والوصول والانتظار", "Bookings, arrivals and the queue") },
    { icon: FileText, text: tx("الزيارة والوصفة والطباعة", "Visits, prescriptions and printing") },
    { icon: ShieldAlert, text: tx("إيقاف الدواء عند الحساسية", "Stops a medicine the patient is allergic to") },
    { icon: Wallet, text: tx("الفواتير والتحصيل والتقارير", "Bills, payments and reports") }
  ];

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(26rem,34rem)_minmax(0,1fr)]">
      <section className="flex flex-col gap-8 bg-card px-6 py-6 sm:px-10 lg:px-14 lg:py-10">
        <div className="flex items-center justify-between">
          <span className="flex items-center gap-2.5">
            <Mark className="size-10" />
            <span className="text-3xl leading-none font-bold rtl:pb-1">{tx("رِفق", "Rifq")}</span>
          </span>
          <Button look="quiet" lang={lang === "ar" ? "en" : "ar"} onClick={() => setLang(lang === "ar" ? "en" : "ar")}>
            <Languages className="size-4.5" aria-hidden />
            {lang === "ar" ? "English" : "العربية"}
          </Button>
        </div>
        <div className="my-auto flex flex-col gap-7">
          <div>
            <h1 className="text-3xl leading-snug font-bold lg:text-4xl lg:leading-snug">{tx("يوم العيادة كله في شاشة واحدة", "The clinic's whole day on one screen")}</h1>
            <p className="mt-3 max-w-[46ch] text-base text-ink-2 lg:text-lg">{tx("الاستقبال يسجّل الوصول، والطبيب يرى التالي في لحظتها. جرّبه الآن بدون تسجيل.", "Reception marks an arrival and the doctor sees who is next at once. Try it now, no sign-up.")}</p>
          </div>
          <div className="flex flex-col gap-3">
            {doors.map((d) => (
              <button
                key={d.role}
                type="button"
                disabled={opening !== null}
                aria-busy={opening === d.role}
                onClick={() => void open(d.role)}
                className={cx(
                  "group flex items-center gap-4 rounded-card border px-5 py-4 text-start transition-colors disabled:opacity-60",
                  d.role === "doctor" ? "border-brand bg-brand text-white hover:border-brand-deep hover:bg-brand-deep" : "border-line-2 bg-card hover:border-brand hover:bg-brand-soft"
                )}
              >
                <IconDisc icon={d.icon} className={cx("size-12", d.role === "doctor" && "!bg-white/15 !text-white")} />
                <span className="flex-1">
                  <span className="block text-lg leading-snug font-semibold">{d.title}</span>
                  <span className={d.role === "doctor" ? "text-white" : "text-ink-2"}>{d.text}</span>
                </span>
                {opening === d.role ? (
                  <LoaderCircle className="size-5 shrink-0 animate-spin" aria-hidden />
                ) : (
                  <span className="transition-transform duration-200 group-hover:-translate-x-1 ltr:group-hover:translate-x-1">
                    <ArrowLeft className="size-5 shrink-0 ltr:-scale-x-100" aria-hidden />
                  </span>
                )}
              </button>
            ))}
          </div>
          {Boolean(error) && (
            <p role="alert" className="rounded-field bg-red-soft px-4 py-3 font-medium text-red-ink">
              {problemText(error, tx)}
            </p>
          )}
          <p className="text-sm text-ink-3">{tx("نسخة خاصة بك بمرضى وهميين. غيّر فيها ما تريد، وتُمسح بعد 24 ساعة.", "A private copy with made-up patients. Change anything, it is deleted after 24 hours.")}</p>
          <details className="border-t border-line pt-3">
            <summary className="flex min-h-11 list-none items-center font-medium text-brand-ink hover:underline">{tx("لدي حساب في عيادة", "I have a clinic account")}</summary>
            <SignIn />
          </details>
        </div>
      </section>

      <section className="flex flex-col justify-center gap-10 overflow-hidden bg-brand-soft py-10 ps-6 sm:ps-10 lg:ps-16">
        <img
          src={lang === "ar" ? "/preview-ar.webp" : "/preview-en.webp"}
          width={1920}
          height={1180}
          alt={tx("شاشة الطبيب في رِفق: المريض التالي وقائمة الانتظار وملخص اليوم", "The doctor's screen in Rifq: the next patient, the queue and the day's numbers")}
          className="h-auto w-[52rem] max-w-none rounded-s-2xl border border-line-2 bg-card shadow-sheet lg:w-[max(62rem,calc(100%+6rem))]"
        />
        <ul className="grid gap-x-8 gap-y-3 pe-6 sm:grid-cols-2 2xl:grid-cols-4">
          {does.map((d) => (
            <li key={d.text} className="flex items-center gap-3 font-medium">
              <d.icon className="size-5 shrink-0 text-brand" strokeWidth={1.9} aria-hidden />
              {d.text}
            </li>
          ))}
        </ul>
      </section>
    </main>
  );
}

function SignIn() {
  const { tx } = useLang();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const submit = async (e: FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const data = new FormData(e.currentTarget);
    setBusy(true);
    setError(null);
    try {
      await send("POST", "/auth/login", { email: data.get("email"), password: data.get("password") });
      await queryClient.invalidateQueries({ queryKey: ["me"] });
    } catch (problem) {
      setError(problem);
      setBusy(false);
    }
  };
  return (
    <form onSubmit={(e) => void submit(e)} className="flex flex-col gap-4 pt-3">
      <Field label={tx("البريد الإلكتروني", "Email")}>{(p) => <input {...p} className="field" name="email" type="email" dir="ltr" autoComplete="username" required />}</Field>
      <Field label={tx("كلمة المرور", "Password")}>{(p) => <input {...p} className="field" name="password" type="password" dir="ltr" autoComplete="current-password" required />}</Field>
      {Boolean(error) && (
        <p role="alert" className="font-medium text-red-ink">
          {problemText(error, tx)}
        </p>
      )}
      <Button look="main" type="submit" busy={busy}>
        {tx("دخول", "Sign in")}
      </Button>
    </form>
  );
}

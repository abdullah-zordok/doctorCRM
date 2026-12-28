import { ArrowLeft, Armchair, Check, LoaderCircle, Stethoscope, Wallet } from "lucide-react";
import { type CSSProperties, type FormEvent, useState } from "react";
import type { Role } from "../../shared/flow.js";
import { queryClient, send } from "../lib/api.js";
import { problemText } from "../lib/errors.js";
import { STATUS, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";
import { Button, cx, Field } from "../ui/kit.js";
import { Mark } from "../ui/logo.js";

const PLACES = [
  { status: "booked", kind: "tablet", color: "#ffffff", icon: null },
  { status: "arrived", kind: "tablet", color: "var(--color-wait)", icon: Armchair },
  { status: "in_visit", kind: "tablet", color: "var(--color-now)", icon: Stethoscope },
  { status: "checkout", kind: "tablet", color: "var(--color-desk)", icon: Wallet },
  { status: "done", kind: "popped", color: "", icon: Check }
] as const;

export function EntryPage() {
  const { tx, lang, setLang } = useLang();
  const f = useFormat();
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

  const doors: { role: Role; title: string; text: string }[] = [
    { role: "doctor", title: tx("ادخل كطبيب", "Enter as the doctor"), text: tx("ترى التالي، وتكتب الزيارة والوصفة", "See who is next, write the visit and prescription") },
    { role: "reception", title: tx("ادخل كموظف استقبال", "Enter as reception"), text: tx("تحجز، وتستقبل المرضى، وتحصّل الدفع", "Book, receive patients and take payments") }
  ];

  return (
    <main className="grid min-h-dvh lg:grid-cols-[minmax(0,1.25fr)_minmax(24rem,1fr)]">
      <section className="on-green flex flex-col justify-between gap-7 bg-green px-6 pt-5 pb-7 text-white sm:px-10 lg:gap-12 lg:px-14 lg:pt-9 lg:pb-12">
        <div className="flex items-center justify-between">
          <Mark className="size-10 lg:size-12" />
          <button type="button" lang={lang === "ar" ? "en" : "ar"} onClick={() => setLang(lang === "ar" ? "en" : "ar")} className="min-h-11 rounded-full px-4 font-medium hover:bg-white/12">
            {lang === "ar" ? "English" : "العربية"}
          </button>
        </div>
        <div>
          <h1 className="text-[clamp(4.5rem,15vw,11rem)] leading-[1.05] font-bold rtl:pb-[0.16em]">{tx("رِفق", "Rifq")}</h1>
          <p className="mt-3 max-w-[26ch] text-xl leading-relaxed text-balance lg:mt-5 lg:text-3xl lg:leading-relaxed">
            {tx("يوم العيادة كله في خط واحد يراه الطبيب والاستقبال معًا.", "The clinic's whole day in one line that the doctor and the desk both see.")}
          </p>
        </div>
        <ol className="grid grid-cols-5 rounded-carton bg-foil px-2 py-4 text-ink sm:px-4 lg:py-6">
          {PLACES.map((p) => (
            <li key={p.status} className="flex flex-col items-center gap-2 text-center">
              <span className="pocket !size-11 sm:!size-14 lg:!size-18" data-kind={p.kind} style={{ "--tablet": p.color } as CSSProperties}>
                {p.icon && <p.icon className="size-5 lg:size-7" strokeWidth={1.8} aria-hidden />}
              </span>
              <span className="text-xs leading-tight font-medium sm:text-sm lg:text-base">{f.pair(STATUS[p.status])}</span>
            </li>
          ))}
        </ol>
      </section>

      <section className="flex flex-col justify-center gap-6 bg-carton px-6 py-8 sm:px-10 lg:px-14">
        <h2 className="text-2xl font-semibold lg:text-3xl">{tx("جرّبه الآن بدون تسجيل", "Try it now, no sign-up")}</h2>
        <div className="flex flex-col gap-3">
          {doors.map((d) => (
            <button
              key={d.role}
              type="button"
              disabled={opening !== null}
              aria-busy={opening === d.role}
              onClick={() => void open(d.role)}
              className={cx(
                "group flex items-center justify-between gap-4 rounded-carton border-2 px-5 py-4 text-start transition-colors disabled:opacity-60 lg:px-6 lg:py-5",
                d.role === "doctor" ? "border-green bg-green text-white hover:border-green-deep hover:bg-green-deep" : "border-green bg-carton hover:bg-green-soft"
              )}
            >
              <span>
                <span className="block text-xl font-semibold">{d.title}</span>
                <span className={d.role === "doctor" ? "text-white/90" : "text-ink-2"}>{d.text}</span>
              </span>
              {opening === d.role ? (
                <LoaderCircle className="size-6 shrink-0 animate-spin" aria-hidden />
              ) : (
                <span className="transition-transform duration-200 group-hover:-translate-x-1 ltr:group-hover:translate-x-1">
                  <ArrowLeft className="size-6 shrink-0 ltr:-scale-x-100" aria-hidden />
                </span>
              )}
            </button>
          ))}
        </div>
        {Boolean(error) && (
          <p role="alert" className="rounded-field bg-red-soft px-4 py-3 font-medium text-red">
            {problemText(error, tx)}
          </p>
        )}
        <p className="max-w-[48ch] text-ink-2">
          {tx("تُفتح لك نسخة خاصة بمرضى وهميين. غيّر فيها ما تريد، وتُمسح بعد 24 ساعة.", "You get a private copy with made-up patients. Change anything you like, it is deleted after 24 hours.")}
        </p>
        <details className="group border-t border-line pt-4">
          <summary className="flex min-h-11 list-none items-center font-medium text-green underline decoration-line-2 underline-offset-4 hover:decoration-green">
            {tx("لدي حساب في عيادة", "I have a clinic account")}
          </summary>
          <SignIn />
        </details>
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
        <p role="alert" className="font-medium text-red">
          {problemText(error, tx)}
        </p>
      )}
      <Button look="main" type="submit" busy={busy}>
        {tx("دخول", "Sign in")}
      </Button>
    </form>
  );
}

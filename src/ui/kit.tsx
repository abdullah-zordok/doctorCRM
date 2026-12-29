import { CircleAlert, Inbox, LoaderCircle, X } from "lucide-react";
import { type ButtonHTMLAttributes, type KeyboardEvent, type ReactNode, useEffect, useId, useRef } from "react";
import { formatRiyals } from "../../shared/money.js";
import type { Allergy, PatientBrief } from "../../shared/types.js";
import type { Status } from "../../shared/flow.js";
import { STATUS, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

/* Buttons */

const LOOK = {
  main: "bg-brand text-white hover:bg-brand-deep",
  line: "border border-line-2 bg-card text-ink hover:border-[#b4bfd0] hover:bg-ground",
  soft: "bg-brand-soft text-brand-ink hover:bg-[#dfe9ff]",
  quiet: "text-ink-2 hover:bg-mute hover:text-ink",
  danger: "bg-red text-white hover:bg-red-ink",
  "danger-line": "border border-line-2 bg-card text-red-ink hover:border-red hover:bg-red-soft"
} as const;
const SIZE = { sm: "min-h-9 px-3.5 text-sm", md: "min-h-11 px-4.5", lg: "min-h-12 px-6 text-base", icon: "size-11 shrink-0", "icon-sm": "size-9 shrink-0" } as const;

export type ButtonLook = { look?: keyof typeof LOOK; size?: keyof typeof SIZE };
export const buttonClass = ({ look = "line", size = "md" }: ButtonLook = {}, extra?: string) =>
  cx(
    "inline-flex items-center justify-center gap-2 rounded-field font-medium whitespace-nowrap transition-colors duration-150 select-none active:translate-y-px disabled:opacity-50 aria-disabled:opacity-50",
    LOOK[look],
    SIZE[size],
    extra
  );

export function Button({ look, size, busy, className, children, ...rest }: ButtonHTMLAttributes<HTMLButtonElement> & ButtonLook & { busy?: boolean }) {
  return (
    <button type="button" {...rest} disabled={rest.disabled || busy} aria-busy={busy || undefined} className={buttonClass({ look, size }, className)}>
      {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

/* Page parts */

export function PageHead({ title, sub, children }: { title: ReactNode; sub?: ReactNode; children?: ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-x-6 gap-y-3">
      <div className="min-w-0">
        <h1 className="text-2xl leading-snug font-bold">{title}</h1>
        {sub && <p className="text-ink-2">{sub}</p>}
      </div>
      {children && <div className="flex gap-2.5 max-sm:w-full max-sm:[&>*]:flex-1">{children}</div>}
    </header>
  );
}

/** Every block on every page is this card: same edge, same padding, same title. */
export function Card({ title, action, children, className, flush }: { title?: ReactNode; action?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={cx("flex min-w-0 flex-col rounded-card border border-line bg-card shadow-card", flush && "@container", className)}>
      {title && (
        <div className="flex min-h-15 items-center justify-between gap-3 px-5 pt-1 sm:px-6">
          <h2 className="text-title font-semibold">{title}</h2>
          {action}
        </div>
      )}
      {flush ? children : <div className={cx("flex-1 px-5 pb-5 sm:px-6 sm:pb-6", !title && "pt-5 sm:pt-6")}>{children}</div>}
    </section>
  );
}

const TONE = {
  brand: "bg-brand-soft text-brand",
  wait: "bg-wait-soft text-wait-ink",
  desk: "bg-desk-soft text-desk",
  done: "bg-done-soft text-done-ink",
  red: "bg-red-soft text-red",
  mute: "bg-mute text-ink-2"
} as const;
export type Tone = keyof typeof TONE;

type Icon = typeof Inbox;
export function IconDisc({ icon: I, tone = "brand", className }: { icon: Icon; tone?: Tone; className?: string }) {
  return (
    <span aria-hidden className={cx("grid size-10 shrink-0 place-items-center rounded-full", TONE[tone], className)}>
      <I className="size-[45%]" strokeWidth={1.9} />
    </span>
  );
}

export function Stats({ children }: { children: ReactNode }) {
  return <ul className="grid grid-cols-2 gap-3 sm:gap-5 xl:grid-cols-4">{children}</ul>;
}

/** A page with a side column. On a narrower screen the side cards go below, two in a row. */
export const split = "grid gap-5 side:grid-cols-[minmax(0,1fr)_20rem] 2xl:grid-cols-[minmax(0,1fr)_23rem]";
export const splitSide = "grid content-start gap-5 md:max-side:grid-cols-2";

export function Stat({ icon, tone, label, value, note }: { icon: Icon; tone: Tone; label: string; value: ReactNode; note?: ReactNode }) {
  return (
    <li className="flex items-center justify-between gap-3 rounded-card border border-line bg-card px-4 py-4 shadow-card sm:px-6 sm:py-5 xl:max-2xl:gap-2 xl:max-2xl:px-5">
      <div className="min-w-0">
        <p className="text-sm text-ink-2 sm:text-[0.9375rem]">{label}</p>
        <p className="text-[1.375rem] leading-tight font-bold whitespace-nowrap tabular-nums sm:text-[1.75rem]">{value}</p>
        {note && <p className="text-xs text-ink-3 sm:text-sm">{note}</p>}
      </div>
      <IconDisc icon={icon} tone={tone} className="size-11 max-sm:hidden 2xl:size-13" />
    </li>
  );
}

/** Tabs with an underline. Arrow keys move between them. */
export function Tabs<T extends string>({ label, value, onChange, options, className, panelId }: { label: string; value: T; onChange: (value: T) => void; options: { value: T; label: string; count?: number; icon?: Icon }[]; className?: string; panelId?: string }) {
  const box = useRef<HTMLDivElement>(null);
  const turn = (e: KeyboardEvent) => {
    const step = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
    if (!step) return;
    e.preventDefault();
    const way = document.documentElement.dir === "rtl" ? -step : step;
    const next = (options.findIndex((o) => o.value === value) + way + options.length) % options.length;
    onChange(options[next]!.value);
    (box.current?.children[next] as HTMLElement | undefined)?.focus();
  };
  return (
    <div ref={box} role="tablist" aria-label={label} onKeyDown={turn} className={cx("flex gap-1 overflow-x-auto border-b border-line px-3 sm:px-4", className)} style={{ scrollbarWidth: "none" }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="tab"
            aria-selected={on}
            aria-controls={panelId}
            tabIndex={on ? 0 : -1}
            onClick={() => onChange(o.value)}
            className={cx(
              "relative flex min-h-13 items-center gap-2 px-3 font-medium whitespace-nowrap transition-colors -outline-offset-4 after:absolute after:inset-x-2 after:bottom-0 after:h-0.5 after:rounded-full",
              on ? "text-brand-ink after:bg-brand" : "text-ink-2 hover:text-ink"
            )}
          >
            {o.icon && <o.icon className="size-4.5" strokeWidth={1.9} aria-hidden />}
            {o.label}
            {o.count !== undefined && <span className={cx("min-w-6 rounded-full px-1.5 text-center text-xs tabular-nums", on ? "bg-brand-soft text-brand-ink" : "bg-mute text-ink-2")}>{o.count}</span>}
          </button>
        );
      })}
    </div>
  );
}

/* Tables: real columns on a wide screen, one stacked card per row on a phone. */

export const table = {
  table: "w-full text-start @max-3xl:block",
  head: "bg-ground/70 text-sm text-ink-2 @max-3xl:sr-only",
  th: "border-b border-line px-3 py-3 text-start font-medium whitespace-nowrap first:ps-6 last:pe-6",
  body: "@max-3xl:block",
  row: "relative border-b border-line transition-colors last:border-b-0 hover:bg-ground/70 @max-3xl:grid @max-3xl:grid-cols-[minmax(0,1fr)_auto] @max-3xl:items-center @max-3xl:gap-x-3 @max-3xl:px-4 @max-3xl:py-3",
  td: "px-3 py-3 align-middle @max-3xl:p-0 @3xl:first:ps-6 @3xl:last:pe-6",
  /** Hidden on a phone, where the same fact sits under the name. */
  wide: "@max-3xl:hidden",
  /** A link or button that makes its whole row pressable. */
  open: "text-start after:absolute after:inset-0"
} as const;

/* Forms */

/** Label, control and problem tied together. The child gets the id and the error state. */
export function Field({
  label,
  error,
  hint,
  className,
  labelClass,
  children
}: {
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  labelClass?: string;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined }) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cx("flex min-w-0 flex-col gap-1.5", className)}>
      <label htmlFor={id} className={cx("text-sm font-medium text-ink-2", labelClass)}>
        {label}
      </label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": note ? `${id}-note` : undefined })}
      {note && (
        <p id={`${id}-note`} className={cx("text-sm", error ? "font-medium text-red-ink" : "text-ink-3")}>
          {note}
        </p>
      )}
    </div>
  );
}

/** The look of one pressable choice, on or off. */
export const chip = (on: boolean, extra?: string) =>
  cx(
    "rounded-field border text-sm font-medium transition-colors",
    on ? "border-brand bg-brand-soft text-brand-ink" : "border-line-2 bg-card text-ink-2 hover:border-[#b4bfd0] hover:text-ink",
    extra
  );

/** One choice out of a few, shown side by side. */
export function Choice<T extends string>({
  label,
  value,
  options,
  onChange,
  hideLabel,
  error,
  wrap
}: {
  label: string;
  value: T | null;
  options: { value: T; label: ReactNode }[];
  onChange: (value: T) => void;
  hideLabel?: boolean;
  error?: string;
  wrap?: boolean;
}) {
  const name = useId();
  return (
    <fieldset className="min-w-0">
      <legend className={hideLabel ? "sr-only" : "mb-1.5 text-sm font-medium text-ink-2"}>{label}</legend>
      <div className={cx("flex gap-2", wrap && "flex-wrap")}>
        {options.map((o) => (
          <label
            key={o.value}
            className={chip(
              value === o.value,
              cx("relative flex min-h-11 cursor-pointer items-center justify-center px-4 text-center whitespace-nowrap has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-brand", !wrap && "flex-1")
            )}
          >
            <input type="radio" name={name} className="absolute inset-0 cursor-pointer opacity-0" checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
      {error && <p className="mt-1.5 text-sm font-medium text-red-ink">{error}</p>}
    </fieldset>
  );
}

/** A focused task over the page. Esc, the close button and the backdrop all leave it. */
export function Dialog({ title, onClose, children, wide, side, footer }: { title: ReactNode; onClose: () => void; children: ReactNode; wide?: boolean; side?: boolean; footer?: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const { tx } = useLang();
  const heading = useId();
  const pressedOutside = useRef(false);
  useEffect(() => {
    const el = ref.current;
    if (el && !el.open) el.showModal();
    // The page behind stops scrolling and keeps its place when the scrollbar goes away.
    const { body, documentElement: html } = document;
    if (body.style.overflow === "hidden") return;
    html.style.paddingRight = `${window.innerWidth - html.clientWidth}px`;
    body.style.overflow = "hidden";
    return () => {
      body.style.overflow = "";
      html.style.paddingRight = "";
    };
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={heading}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
      onPointerDown={(e) => {
        pressedOutside.current = e.target === e.currentTarget;
      }}
      onClick={(e) => {
        if (e.target === e.currentTarget && pressedOutside.current) onClose();
      }}
      className={cx(
        "fixed inset-0 overflow-hidden bg-card p-0 shadow-sheet",
        side ? "my-0 ms-auto me-0 h-dvh max-h-dvh w-full max-w-md" : "m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] rounded-2xl max-sm:mb-3",
        !side && (wide ? "max-w-5xl" : "max-w-xl")
      )}
    >
      <div className={cx("flex flex-col", side ? "h-full" : "max-h-[92dvh]")}>
        <header className="flex items-center justify-between gap-3 border-b border-line py-3.5 ps-6 pe-4">
          <h2 id={heading} className="text-lg font-semibold">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label={tx("إغلاق", "Close")} className={buttonClass({ look: "quiet", size: "icon-sm" })}>
            <X className="size-5" aria-hidden />
          </button>
        </header>
        <div className={cx("overflow-y-auto overscroll-contain px-6 py-5", side && "flex-1")}>{children}</div>
        {footer && <footer className="flex flex-wrap items-center justify-end gap-2.5 border-t border-line px-6 py-4">{footer}</footer>}
      </div>
    </dialog>
  );
}

/* People */

const TINT = ["bg-[#e3edff] text-[#1249b8]", "bg-[#e2f5ea] text-[#0a6b3d]", "bg-[#f0e9fd] text-[#5b2fc0]", "bg-[#fff0d9] text-[#8a4b00]", "bg-[#def3f6] text-[#0b5f6e]", "bg-[#fde8ef] text-[#a01850]"];
const initials = (name: string) => {
  const words = name.replace(/^(د\.|Dr\.?)\s*/i, "").split(/\s+/).filter(Boolean);
  const last = words.length > 1 ? (words.at(-1) ?? "").replace(/^(ال|Al-?)(?=\S\S)/i, "") : "";
  return [words[0]?.[0], last[0]].filter(Boolean).join("\u200c ");
};
/** Two letters on a tint that stays the same for the same person. */
export function Avatar({ id, name, className }: { id: string; name: string; className?: string }) {
  let sum = 0;
  for (const c of id) sum = (sum * 31 + c.charCodeAt(0)) % 997;
  return (
    <span aria-hidden className={cx("grid size-10 shrink-0 place-items-center rounded-full text-sm leading-none font-semibold", TINT[sum % TINT.length], className)}>
      {initials(name)}
    </span>
  );
}

export function FileNo({ no, className }: { no: number; className?: string }) {
  const { tx } = useLang();
  return (
    <span className={cx("whitespace-nowrap tabular-nums", className)}>
      {tx("ملف", "File")} {no}
    </span>
  );
}

export function AllergyTag({ allergies, full }: { allergies: Allergy[]; full?: boolean }) {
  const { tx } = useLang();
  const f = useFormat();
  if (allergies.length === 0) return null;
  const names = allergies.map(f.allergy).join(f.sep);
  return (
    <span className={cx("inline-flex max-w-full items-center gap-1.5 rounded-md bg-red-soft font-medium text-red-ink", full ? "px-3 py-1.5 text-sm" : "px-2 py-0.5 text-xs")}>
      <CircleAlert className={cx("shrink-0", full ? "size-4" : "size-3.5")} aria-hidden />
      <span className="truncate">
        {tx("حساسية", "Allergy")}: {names}
      </span>
    </span>
  );
}

const TAG: Record<Status, string> = {
  booked: "bg-mute text-ink-2",
  arrived: "bg-wait-soft text-wait-ink",
  in_visit: "bg-brand-soft text-brand-ink",
  checkout: "bg-desk-soft text-desk-ink",
  done: "bg-done-soft text-done-ink",
  no_show: "bg-red-soft text-red-ink",
  cancelled: "bg-red-soft text-red-ink"
};
export const pill = "inline-flex items-center rounded-lg px-2.5 py-1 text-xs font-medium whitespace-nowrap";
export function StatusTag({ status }: { status: Status }) {
  const { pair } = useFormat();
  return <span className={cx(pill, TAG[status])}>{pair(STATUS[status])}</span>;
}

/** Name, file number and age, with the initials beside them. The same everywhere a person appears. */
export function PersonLine({ patient, big, children, off }: { patient: PatientBrief; big?: boolean; off?: boolean; children?: ReactNode }) {
  const { name } = useLang();
  const f = useFormat();
  return (
    <span className="flex min-w-0 items-center gap-3">
      <Avatar id={patient.id} name={name(patient)} className={big ? "size-13 text-base" : undefined} />
      <span className="flex min-w-0 flex-col">
        <span className={cx("truncate font-semibold", big && "text-lg", off && "text-ink-3 line-through decoration-ink-3/50")}>{name(patient)}</span>
        <span className="truncate text-sm text-ink-3">
          {children ?? (
            <>
              <FileNo no={patient.fileNo} />
              {f.sep}
              {f.gender(patient.gender)}
              {f.sep}
              {f.age(patient.birthDate)}
            </>
          )}
        </span>
      </span>
    </span>
  );
}

/* States */

export function Empty({ title, icon = Inbox, children }: { title: string; icon?: Icon; children?: ReactNode }) {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 px-6 py-10 text-center">
      <IconDisc icon={icon} tone="mute" className="size-12" />
      <p className="max-w-[36ch] text-ink-2">{title}</p>
      {children}
    </div>
  );
}

export function Loading({ rows = 5 }: { rows?: number }) {
  const { tx } = useLang();
  return (
    <div role="status" className="flex flex-col gap-3 p-5 sm:p-6">
      <span className="sr-only">{tx("جارٍ التحميل", "Loading")}</span>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="h-11 animate-pulse rounded-field bg-mute" style={{ animationDelay: `${i * 90}ms` }} />
      ))}
    </div>
  );
}

export const Money = ({ halalas, className }: { halalas: number; className?: string }) => {
  const f = useFormat();
  return <span className={cx("whitespace-nowrap tabular-nums", className)}>{f.money(halalas)}</span>;
};
/** An amount as a headline: the number leads and the currency steps back. */
export const BigMoney = ({ halalas }: { halalas: number }) => {
  const { lang, tx } = useLang();
  const unit = <small className="text-[0.58em] font-semibold text-ink-2">{tx("ريال", "SAR")}</small>;
  const number = formatRiyals(halalas);
  return <span className="whitespace-nowrap tabular-nums">{lang === "ar" ? <>{number} {unit}</> : <>{unit} {number}</>}</span>;
};
export const Ltr = ({ children, className }: { children: ReactNode; className?: string }) => (
  <bdi dir="ltr" className={cx("whitespace-nowrap", className)}>
    {children}
  </bdi>
);

/** An empty cell reads as "nothing here", not as something that failed to load. */
export const Nothing = () => {
  const { tx } = useLang();
  return (
    <span className="text-ink-3">
      <span aria-hidden>-</span>
      <span className="sr-only">{tx("لا يوجد", "None")}</span>
    </span>
  );
};

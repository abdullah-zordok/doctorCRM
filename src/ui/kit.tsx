import { LoaderCircle, X } from "lucide-react";
import { type ButtonHTMLAttributes, type ReactNode, useEffect, useId, useRef } from "react";
import type { Allergy, PatientBrief } from "../../shared/types.js";
import type { Status } from "../../shared/flow.js";
import { STATUS, useFormat } from "../lib/format.js";
import { useLang } from "../lib/lang.js";

export const cx = (...parts: (string | false | null | undefined)[]) => parts.filter(Boolean).join(" ");

const LOOK = {
  main: "bg-green text-white hover:bg-green-deep",
  now: "bg-now text-ink hover:bg-[#ff9db0]",
  line: "border border-line-2 bg-carton text-ink hover:border-ink-3 hover:bg-ground",
  soft: "bg-green-soft text-green-deep hover:bg-[#cbe0d5]",
  quiet: "text-ink-2 hover:bg-ink/6 hover:text-ink",
  danger: "bg-red text-white hover:bg-[#8f1216]",
  "danger-line": "border border-line-2 bg-carton text-red hover:border-red hover:bg-red-soft"
} as const;
const SIZE = { sm: "min-h-9 px-3.5 text-sm", md: "min-h-11 px-5", lg: "min-h-13 px-7 text-lg", icon: "size-11 shrink-0" } as const;

export type ButtonLook = { look?: keyof typeof LOOK; size?: keyof typeof SIZE };
export const buttonClass = ({ look = "line", size = "md" }: ButtonLook = {}, extra?: string) =>
  cx(
    "inline-flex items-center justify-center gap-2 rounded-full font-medium whitespace-nowrap transition-colors duration-150 select-none active:translate-y-px disabled:opacity-55 aria-disabled:opacity-55",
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

/** Label, control and problem tied together. The child gets the id and the error state. */
export function Field({
  label,
  error,
  hint,
  className,
  children
}: {
  label: string;
  error?: string;
  hint?: string;
  className?: string;
  children: (props: { id: string; "aria-invalid": boolean; "aria-describedby": string | undefined }) => ReactNode;
}) {
  const id = useId();
  const note = error ?? hint;
  return (
    <div className={cx("flex flex-col gap-1.5", className)}>
      <label htmlFor={id} className="text-sm font-medium text-ink-2">
        {label}
      </label>
      {children({ id, "aria-invalid": Boolean(error), "aria-describedby": note ? `${id}-note` : undefined })}
      {note && (
        <p id={`${id}-note`} className={cx("text-sm", error ? "font-medium text-red" : "text-ink-3")}>
          {note}
        </p>
      )}
    </div>
  );
}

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
      <div className={cx("flex gap-1.5", wrap && "flex-wrap")}>
        {options.map((o) => (
          <label
            key={o.value}
            className={cx(
              "relative flex min-h-10.5 cursor-pointer items-center justify-center rounded-full border px-4 text-center text-sm font-medium transition-colors has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-green",
              !wrap && "flex-1",
              value === o.value ? "border-green bg-green text-white" : "border-line-2 bg-carton text-ink-2 hover:border-ink-3 hover:text-ink"
            )}
          >
            <input type="radio" name={name} className="absolute inset-0 cursor-pointer opacity-0" checked={value === o.value} onChange={() => onChange(o.value)} />
            {o.label}
          </label>
        ))}
      </div>
      {error && <p className="mt-1.5 text-sm font-medium text-red">{error}</p>}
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
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = "";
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
        "fixed inset-0 overflow-hidden bg-carton p-0 shadow-sheet",
        side ? "my-0 ms-auto me-0 h-dvh max-h-dvh w-full max-w-md" : "m-auto max-h-[92dvh] w-[calc(100%-1.5rem)] rounded-carton max-sm:mb-3",
        !side && (wide ? "max-w-3xl" : "max-w-lg")
      )}
    >
      <div className={cx("flex flex-col", side ? "h-full" : "max-h-[92dvh]")}>
        <header className="on-green flex items-center justify-between gap-3 bg-green py-3 ps-5 pe-2.5 text-white">
          <h2 id={heading} className="text-lg font-semibold">
            {title}
          </h2>
          <button type="button" onClick={onClose} aria-label={tx("إغلاق", "Close")} className="grid size-10 place-items-center rounded-full hover:bg-white/15">
            <X className="size-5" aria-hidden />
          </button>
        </header>
        <div className={cx("overflow-y-auto overscroll-contain p-5", side && "flex-1")}>{children}</div>
        {footer && <footer className="flex flex-wrap items-center justify-end gap-2 border-t border-line bg-ground/60 px-5 py-3">{footer}</footer>}
      </div>
    </dialog>
  );
}

/** The number block beside a name, like the strength on a medicine box. */
export function FileBlock({ no, className }: { no: number; className?: string }) {
  const { tx } = useLang();
  return (
    <span className={cx("inline-grid place-items-center rounded-[3px] bg-green px-1.5 py-0.5 text-xs leading-tight font-semibold text-white", className)}>
      <span className="sr-only">{tx("ملف", "File")} </span>
      {no}
    </span>
  );
}

export function AllergyTag({ allergies, full }: { allergies: Allergy[]; full?: boolean }) {
  const { tx } = useLang();
  const f = useFormat();
  if (allergies.length === 0) return null;
  const names = allergies.map(f.allergy).join(f.sep);
  return (
    <span className={cx("inline-flex items-center gap-1.5 rounded-[3px] bg-red font-semibold text-white", full ? "px-2.5 py-1 text-sm" : "px-1.5 py-0.5 text-xs leading-tight")}>
      <svg viewBox="0 0 12 12" className="size-3 shrink-0" aria-hidden>
        <path d="M6 1 11.4 11H.6z" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinejoin="round" />
        <path d="M6 4.6v3M6 9.1v.1" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
      </svg>
      {tx("حساسية", "Allergy")}: {names}
    </span>
  );
}

const TAG: Record<Status, string> = {
  booked: "border border-line-2 text-ink-2",
  arrived: "bg-wait text-ink",
  in_visit: "bg-now text-ink",
  checkout: "bg-desk text-ink",
  done: "bg-foil text-ink-2",
  no_show: "border border-line-2 text-ink-3 line-through decoration-ink-3/60",
  cancelled: "border border-line-2 text-ink-3 line-through decoration-ink-3/60"
};
export function StatusTag({ status }: { status: Status }) {
  const { pair } = useFormat();
  return <span className={cx("inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-medium whitespace-nowrap", TAG[status])}>{pair(STATUS[status])}</span>;
}

export function PersonLine({ patient, big }: { patient: PatientBrief; big?: boolean }) {
  const { name } = useLang();
  const f = useFormat();
  return (
    <span className="flex min-w-0 flex-col">
      <span className="flex min-w-0 items-center gap-2">
        <span className={cx("truncate font-semibold", big && "text-lg")}>{name(patient)}</span>
        <FileBlock no={patient.fileNo} />
      </span>
      <span className="text-sm text-ink-3">
        {f.gender(patient.gender)}{f.sep}{f.age(patient.birthDate)}
      </span>
    </span>
  );
}

export function Empty({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-3 px-6 py-10 text-center">
      <span aria-hidden className="pocket" data-kind="free" />
      <p className="max-w-[34ch] text-ink-2">{title}</p>
      {children}
    </div>
  );
}

export function Loading({ rows = 5 }: { rows?: number }) {
  const { tx } = useLang();
  return (
    <div role="status" className="flex flex-col gap-3 p-5">
      <span className="sr-only">{tx("جارٍ التحميل", "Loading")}</span>
      {Array.from({ length: rows }, (_, i) => (
        <span key={i} className="h-11 animate-pulse rounded-field bg-ground" style={{ animationDelay: `${i * 90}ms` }} />
      ))}
    </div>
  );
}

export const Money = ({ halalas, className }: { halalas: number; className?: string }) => {
  const f = useFormat();
  return <span className={cx("whitespace-nowrap tabular-nums", className)}>{f.money(halalas)}</span>;
};
export const Ltr = ({ children, className }: { children: ReactNode; className?: string }) => (
  <bdi dir="ltr" className={className}>
    {children}
  </bdi>
);

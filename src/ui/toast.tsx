import { CircleAlert, CircleCheck } from "lucide-react";
import { createContext, type ReactNode, use, useCallback, useMemo, useRef, useState } from "react";
import { problemText } from "../lib/errors.js";
import { useLang } from "../lib/lang.js";
import { cx } from "./kit.js";

type Toast = { id: number; text: string; bad: boolean };
const Context = createContext<{ say: (text: string) => void; fail: (error: unknown) => void } | null>(null);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const next = useRef(1);
  const { tx } = useLang();

  const add = useCallback((text: string, bad: boolean) => {
    const id = next.current++;
    setList((old) => [...old.slice(-1), { id, text, bad }]);
    setTimeout(() => setList((old) => old.filter((t) => t.id !== id)), bad ? 7000 : 3200);
  }, []);
  const value = useMemo(() => ({ say: (text: string) => add(text, false), fail: (error: unknown) => add(problemText(error, tx), true) }), [add, tx]);

  return (
    <Context value={value}>
      {children}
      {/* A popover sits above open dialogs, so messages are never hidden behind one. */}
      <div
        ref={(el) => {
          if (!el || !("showPopover" in el)) return;
          if (list.length > 0) {
            if (el.matches(":popover-open")) el.hidePopover();
            el.showPopover();
          } else if (el.matches(":popover-open")) el.hidePopover();
        }}
        popover="manual"
        role="status"
        className="no-print pointer-events-none fixed inset-x-0 top-auto bottom-24 m-0 mx-auto w-fit max-w-[min(92vw,30rem)] flex-col items-center gap-2 overflow-visible bg-transparent p-0 open:flex lg:bottom-8"
      >
        {list.map((t) => (
          <p
            key={t.id}
            className={cx("flex items-start gap-2.5 rounded-carton px-4 py-3 font-medium text-white shadow-sheet", t.bad ? "bg-red" : "bg-ink")}
            style={{ animation: "toast-in 180ms var(--ease-out-soft)" }}
          >
            {t.bad ? <CircleAlert className="mt-0.5 size-5 shrink-0" aria-hidden /> : <CircleCheck className="mt-0.5 size-5 shrink-0" aria-hidden />}
            {t.text}
          </p>
        ))}
      </div>
    </Context>
  );
}

export function useToast() {
  const value = use(Context);
  if (!value) throw new Error("ToastProvider is missing");
  return value;
}

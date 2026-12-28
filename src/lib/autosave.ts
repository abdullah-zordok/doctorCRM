import { useEffect, useState } from "react";
import { ApiProblem } from "./api.js";

export type SaveState = "saved" | "waiting" | "saving" | "failed" | "conflict";

/** One request at a time, always with the latest value. */
function createSaver<T>(save: (value: T) => Promise<void>, delay: number, show: (state: SaveState) => void) {
  let pending: { value: T } | null = null;
  let running: Promise<void> | null = null;
  let timer: ReturnType<typeof setTimeout> | undefined;
  let stopped = false;

  const later = (ms: number) => {
    clearTimeout(timer);
    timer = setTimeout(() => void flush().catch(() => undefined), ms);
  };

  async function flush(): Promise<void> {
    clearTimeout(timer);
    while (running || pending) {
      if (running) {
        await running.catch(() => undefined);
        continue;
      }
      const next = pending;
      if (!next) break;
      pending = null;
      show("saving");
      running = save(next.value).finally(() => {
        running = null;
      });
      try {
        await running;
      } catch (error) {
        pending ??= next;
        const known = error instanceof ApiProblem ? error : null;
        // A conflict waits for the person. A lost connection is tried again.
        stopped = known?.code === "visit_changed" || known?.code === "visit_signed";
        show(stopped ? "conflict" : "failed");
        if (!known || known.status === 0 || known.status >= 500) later(5000);
        throw error;
      }
    }
    show("saved");
  }

  return {
    flush,
    queue(value: T) {
      pending = { value };
      if (stopped) return;
      show("waiting");
      later(delay);
    },
    isDirty: () => pending !== null || running !== null,
    leave() {
      if (pending && !stopped) void flush().catch(() => undefined);
      else clearTimeout(timer);
    }
  };
}

/** `save` is read once, so it must not depend on values that change later. */
export function useAutosave<T>(save: (value: T) => Promise<void>, delay = 700) {
  const [state, setState] = useState<SaveState>("saved");
  const [saver] = useState(() => createSaver(save, delay, setState));

  // Leaving the page inside the app saves first; closing the tab asks.
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (saver.isDirty()) e.preventDefault();
    };
    window.addEventListener("beforeunload", warn);
    return () => {
      window.removeEventListener("beforeunload", warn);
      saver.leave();
    };
  }, [saver]);

  return { state, queue: saver.queue, flush: saver.flush };
}

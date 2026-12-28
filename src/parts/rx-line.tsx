import type { RxItem } from "../../shared/types.js";
import { useFormat } from "../lib/format.js";

/** Keeps "500 mg" and "160/4.5 mcg" in reading order inside an Arabic sentence. */
export const steady = (text: string) => text.replace(/\d[\d.,/]*\s*(?:mg|mcg|g|ml|IU|%)(?:\/\d*\s*(?:ml|mg))?/gi, (unit) => `\u2066${unit}\u2069`);

export function RxLine({ item, note }: { item: RxItem; note?: boolean }) {
  const f = useFormat();
  return (
    <>
      <bdi className="font-medium">{item.drug}</bdi> <span className="text-ink-2">{[item.form, item.dose, item.times, item.days, note ? item.note : ""].filter(Boolean).map(steady).join(f.sep)}</span>
    </>
  );
}

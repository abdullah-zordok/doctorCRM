import { and, lt, sql } from "drizzle-orm";
import type { Db } from "./db.js";
import { counters } from "./schema.js";

/** Counts one use and says whether it is still within the limit. Shared by all server instances. */
export async function hit(db: Db, key: string, windowSeconds: number, max: number): Promise<boolean> {
  const start = new Date(Math.floor(Date.now() / (windowSeconds * 1000)) * windowSeconds * 1000);
  const [row] = await db
    .insert(counters)
    .values({ key, windowStart: start, count: 1 })
    .onConflictDoUpdate({ target: [counters.key, counters.windowStart], set: { count: sql`${counters.count} + 1` } })
    .returning({ count: counters.count });
  return (row?.count ?? 1) <= max;
}

export async function clearOldCounters(db: Db) {
  await db.delete(counters).where(and(lt(counters.windowStart, new Date(Date.now() - 2 * 86_400_000))));
}

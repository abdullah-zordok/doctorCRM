import { desc, eq } from "drizzle-orm";
import type { EventRow } from "../../shared/types.js";
import type { Db } from "../db.js";
import type { Actor } from "../http.js";
import { events, users } from "../schema.js";

export async function log(actor: Actor, action: string, subject = "", db: Db = actor.db) {
  await db.insert(events).values({ clinicId: actor.clinic.id, userId: actor.user.id, action, subject });
}

export async function listEvents(actor: Actor): Promise<EventRow[]> {
  const rows = await actor.db
    .select({ e: events, byAr: users.nameAr, byEn: users.nameEn })
    .from(events)
    .leftJoin(users, eq(users.id, events.userId))
    .where(eq(events.clinicId, actor.clinic.id))
    .orderBy(desc(events.createdAt))
    .limit(60);
  return rows.map(({ e, byAr, byEn }) => ({
    id: e.id,
    action: e.action,
    subject: e.subject,
    createdAt: e.createdAt.toISOString(),
    byAr: byAr ?? "",
    byEn: byEn ?? ""
  }));
}

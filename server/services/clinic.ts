import { and, asc, eq } from "drizzle-orm";
import type { z } from "zod";
import type { ClinicInput, staffInput } from "../../shared/schemas.js";
import type { Clinic as ClinicDto, StaffMember } from "../../shared/types.js";
import { hashPassword } from "../auth.js";
import { type Actor, type Clinic, iso, isDuplicate, Problem } from "../http.js";
import { clinics, sessions, users } from "../schema.js";
import { log } from "./log.js";

export const clinicDto = (c: Clinic): ClinicDto => ({
  id: c.id,
  nameAr: c.nameAr,
  nameEn: c.nameEn,
  specialtyAr: c.specialtyAr,
  specialtyEn: c.specialtyEn,
  phone: c.phone,
  addressAr: c.addressAr,
  addressEn: c.addressEn,
  workDays: c.workDays,
  shifts: c.shifts,
  slotMinutes: c.slotMinutes,
  feeNew: c.feeNew,
  feeFollowUp: c.feeFollowUp,
  feeProcedure: c.feeProcedure,
  vatEnabled: c.vatEnabled,
  isDemo: c.isDemo,
  expiresAt: iso(c.expiresAt)
});

export async function updateClinic(actor: Actor, input: ClinicInput) {
  await actor.db.update(clinics).set(input).where(eq(clinics.id, actor.clinic.id));
  await log(actor, "clinic_edited");
}

export async function listStaff(actor: Actor): Promise<StaffMember[]> {
  return actor.db
    .select({ id: users.id, role: users.role, nameAr: users.nameAr, nameEn: users.nameEn, email: users.email, isActive: users.isActive })
    .from(users)
    .where(eq(users.clinicId, actor.clinic.id))
    .orderBy(asc(users.createdAt));
}

export async function addStaff(actor: Actor, input: z.output<typeof staffInput>) {
  const { password, ...rest } = input;
  try {
    await actor.db
      .insert(users)
      .values({ ...rest, role: "reception", clinicId: actor.clinic.id, passwordHash: await hashPassword(password) });
  } catch (error) {
    if (isDuplicate(error)) throw new Problem(409, "email_used");
    throw error;
  }
  await log(actor, "staff_added", input.nameAr);
}

/** Turning someone off also ends every session they have open. */
export async function setStaffActive(actor: Actor, id: string, isActive: boolean) {
  const [row] = await actor.db
    .update(users)
    .set({ isActive })
    .where(and(eq(users.id, id), eq(users.clinicId, actor.clinic.id), eq(users.role, "reception")))
    .returning();
  if (!row) throw new Problem(404, "not_found");
  if (!isActive) await actor.db.delete(sessions).where(eq(sessions.userId, id));
  await log(actor, isActive ? "staff_on" : "staff_off", row.nameAr);
}

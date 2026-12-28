import { and, asc, count, desc, eq, inArray, like, ne, type SQL, sql } from "drizzle-orm";
import { foldArabic, foldName } from "../../shared/text.js";
import type { Allergy, PatientBrief, PatientFile, PatientRow } from "../../shared/types.js";
import type { z } from "zod";
import type { allergyInput, newPatientInput, PatientInput } from "../../shared/schemas.js";
import type { Db } from "../db.js";
import { type Actor, isDuplicate, Problem } from "../http.js";
import { allergies, clinics, patients } from "../schema.js";
import { listForPatient } from "./appointments.js";
import { invoicesFor } from "./billing.js";
import { log } from "./log.js";
import { visitsFor } from "./visits.js";

export type PatientRecord = typeof patients.$inferSelect;

export async function allergiesOf(db: Db, ids: string[]): Promise<Map<string, Allergy[]>> {
  const map = new Map<string, Allergy[]>();
  if (ids.length === 0) return map;
  const rows = await db
    .select()
    .from(allergies)
    .where(inArray(allergies.patientId, [...new Set(ids)]))
    .orderBy(asc(allergies.createdAt));
  for (const row of rows) {
    const list = map.get(row.patientId) ?? [];
    list.push({ id: row.id, substance: row.substance, cls: row.cls, reaction: row.reaction });
    map.set(row.patientId, list);
  }
  return map;
}

export const brief = (p: PatientRecord, list: Allergy[] = []): PatientBrief => ({
  id: p.id,
  fileNo: p.fileNo,
  nameAr: p.nameAr,
  nameEn: p.nameEn,
  phone: p.phone,
  gender: p.gender,
  birthDate: p.birthDate,
  isCitizen: p.isCitizen,
  allergies: list
});

export async function getPatient(actor: Actor, id: string): Promise<PatientRecord> {
  const [row] = await actor.db
    .select()
    .from(patients)
    .where(and(eq(patients.id, id), eq(patients.clinicId, actor.clinic.id)))
    .limit(1);
  if (!row) throw new Problem(404, "patient_missing");
  return row;
}

function searchFields(input: { nameAr: string; nameEn: string; phone: string }, fileNo: number) {
  const local = input.phone.startsWith("+966") ? `0${input.phone.slice(4)}` : "";
  return {
    foldedName: foldName(input.nameAr),
    searchText: [foldName(input.nameAr), foldArabic(input.nameEn), fileNo, local, input.phone.slice(1)].join(" ")
  };
}

export function matches(q: string): SQL | undefined {
  const words = foldName(q).split(" ").filter(Boolean).slice(0, 6);
  return words.length ? and(...words.map((w) => like(patients.searchText, `%${w}%`))) : undefined;
}

const PAGE = 30;

export async function listPatients(actor: Actor, q: string, page: number) {
  const where = and(eq(patients.clinicId, actor.clinic.id), matches(q));
  const [rows, [total]] = await Promise.all([
    actor.db
      .select({
        p: patients,
        // The outer id is written out in full: inside a subquery a bare "id" would mean the inner table's own.
        lastVisit: sql<string | null>`(select max(v.started_at) from visits v where v.patient_id = patients.id and v.signed_at is not null)`,
        nextAppointment: sql<string | null>`(select min(a.starts_at) from appointments a where a.patient_id = patients.id and a.status = 'booked' and a.starts_at > now())`,
        due: sql<number>`(select coalesce(sum(i.total), 0) - coalesce(sum((select coalesce(sum(y.amount), 0) from payments y where y.invoice_id = i.id and y.voided_at is null)), 0) from invoices i where i.patient_id = patients.id)`
      })
      .from(patients)
      .where(where)
      .orderBy(q ? asc(patients.foldedName) : desc(patients.createdAt), asc(patients.fileNo))
      .limit(PAGE)
      .offset((page - 1) * PAGE),
    actor.db.select({ n: count() }).from(patients).where(where)
  ]);
  const known = await allergiesOf(
    actor.db,
    rows.map((r) => r.p.id)
  );
  const items: PatientRow[] = rows.map((r) => ({
    ...brief(r.p, known.get(r.p.id)),
    lastVisit: r.lastVisit ? new Date(r.lastVisit).toISOString() : null,
    nextAppointment: r.nextAppointment ? new Date(r.nextAppointment).toISOString() : null,
    due: Number(r.due)
  }));
  return { items, total: total?.n ?? 0, page, pages: Math.max(1, Math.ceil((total?.n ?? 0) / PAGE)) };
}

export async function createPatient(actor: Actor, input: z.output<typeof newPatientInput>): Promise<PatientBrief> {
  const { allergies: list, ...data } = input;
  if (actor.user.role !== "doctor") data.conditions = [];
  try {
    const row = await actor.db.transaction(async (tx) => {
      const [numbered] = await tx
        .update(clinics)
        .set({ nextFileNo: sql`${clinics.nextFileNo} + 1` })
        .where(eq(clinics.id, actor.clinic.id))
        .returning({ next: clinics.nextFileNo });
      const fileNo = (numbered?.next ?? 1) - 1;
      const [created] = await tx
        .insert(patients)
        .values({ ...data, clinicId: actor.clinic.id, fileNo, ...searchFields(data, fileNo) })
        .returning();
      if (!created) throw new Error("patient insert returned nothing");
      if (list.length) {
        await tx
          .insert(allergies)
          .values(list.map((a) => ({ ...a, clinicId: actor.clinic.id, patientId: created.id })));
      }
      await log(actor, "patient_added", `${created.nameAr} (${fileNo})`, tx);
      return created;
    });
    return brief(row, (await allergiesOf(actor.db, [row.id])).get(row.id));
  } catch (error) {
    if (!isDuplicate(error)) throw error;
    const [same] = await actor.db
      .select({ id: patients.id, nameAr: patients.nameAr, nameEn: patients.nameEn, fileNo: patients.fileNo })
      .from(patients)
      .where(
        and(
          eq(patients.clinicId, actor.clinic.id),
          eq(patients.phone, data.phone),
          eq(patients.foldedName, foldName(data.nameAr))
        )
      )
      .limit(1);
    throw new Problem(409, "patient_exists", same);
  }
}

export async function updatePatient(actor: Actor, id: string, input: PatientInput) {
  const current = await getPatient(actor, id);
  const conditions = actor.user.role === "doctor" ? input.conditions : current.conditions;
  try {
    await actor.db
      .update(patients)
      .set({ ...input, conditions, ...searchFields(input, current.fileNo), updatedAt: new Date() })
      .where(and(eq(patients.id, id), eq(patients.clinicId, actor.clinic.id)));
  } catch (error) {
    if (isDuplicate(error)) throw new Problem(409, "patient_exists");
    throw error;
  }
  await log(actor, "patient_edited", `${input.nameAr} (${current.fileNo})`);
}

export async function addAllergy(actor: Actor, patientId: string, input: z.output<typeof allergyInput>) {
  const patient = await getPatient(actor, patientId);
  await actor.db.insert(allergies).values({ ...input, clinicId: actor.clinic.id, patientId });
  await log(actor, "allergy_added", `${patient.nameAr}: ${input.substance}`);
}

export async function removeAllergy(actor: Actor, patientId: string, allergyId: string) {
  const patient = await getPatient(actor, patientId);
  const [gone] = await actor.db
    .delete(allergies)
    .where(and(eq(allergies.id, allergyId), eq(allergies.patientId, patientId), eq(allergies.clinicId, actor.clinic.id)))
    .returning();
  if (!gone) throw new Problem(404, "not_found");
  await log(actor, "allergy_removed", `${patient.nameAr}: ${gone.substance}`);
}

export async function patientFile(actor: Actor, id: string): Promise<PatientFile> {
  const p = await getPatient(actor, id);
  const doctor = actor.user.role === "doctor";
  const [known, appointmentList, visitList, invoiceList, family] = await Promise.all([
    allergiesOf(actor.db, [id]),
    listForPatient(actor, id),
    doctor ? visitsFor(actor, id) : Promise.resolve([]),
    invoicesFor(actor, { patientId: id }),
    actor.db
      .select({ id: patients.id, nameAr: patients.nameAr, nameEn: patients.nameEn, fileNo: patients.fileNo })
      .from(patients)
      .where(and(eq(patients.clinicId, actor.clinic.id), eq(patients.phone, p.phone), ne(patients.id, id)))
      .orderBy(asc(patients.fileNo))
      .limit(8)
  ]);
  return {
    patient: {
      ...brief(p, known.get(id)),
      conditions: doctor ? p.conditions : [],
      note: p.note,
      createdAt: p.createdAt.toISOString()
    },
    appointments: appointmentList,
    visits: visitList,
    invoices: invoiceList.map(({ patient: _patient, ...rest }) => rest),
    family
  };
}

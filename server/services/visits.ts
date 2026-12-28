import { and, asc, desc, eq, gte, inArray, isNull, isNotNull, lt, sql } from "drizzle-orm";
import type { z } from "zod";
import { checkPrescription } from "../../shared/drugs.js";
import type { rxInput, VisitInput } from "../../shared/schemas.js";
import { addDays, at, dayOf } from "../../shared/time.js";
import type { Prescription, Visit, VisitPage } from "../../shared/types.js";
import type { Db } from "../db.js";
import { type Actor, iso, Problem } from "../http.js";
import { addenda, appointments, clinics, prescriptions, users, visits } from "../schema.js";
import { createVisitInvoice } from "./billing.js";
import { log } from "./log.js";
import { allergiesOf, brief, getPatient } from "./patients.js";

type VisitRow = typeof visits.$inferSelect;
const tenths = (value: number | null) => (value === null ? null : Math.round(value * 10));
const whole = (value: number | null) => (value === null ? null : value / 10);

const rx = (row: typeof prescriptions.$inferSelect): Prescription => ({
  id: row.id,
  rxNo: row.rxNo,
  items: row.items,
  advice: row.advice,
  overrideReason: row.overrideReason,
  issuedAt: iso(row.issuedAt),
  voidedAt: iso(row.voidedAt),
  voidReason: row.voidReason
});

/** Visits with everything written on them, newest first. */
async function load(actor: Actor, where: ReturnType<typeof and>, limit = 40): Promise<Visit[]> {
  const rows = await actor.db
    .select({ v: visits, type: appointments.type, d: users })
    .from(visits)
    .innerJoin(appointments, eq(appointments.id, visits.appointmentId))
    .innerJoin(users, eq(users.id, visits.doctorId))
    .where(and(eq(visits.clinicId, actor.clinic.id), where))
    .orderBy(desc(visits.startedAt))
    .limit(limit);
  const ids = rows.map((r) => r.v.id);
  if (ids.length === 0) return [];
  const [rxRows, addRows] = await Promise.all([
    actor.db.select().from(prescriptions).where(inArray(prescriptions.visitId, ids)).orderBy(asc(prescriptions.createdAt)),
    actor.db
      .select({ a: addenda, authorAr: users.nameAr, authorEn: users.nameEn })
      .from(addenda)
      .innerJoin(users, eq(users.id, addenda.authorId))
      .where(inArray(addenda.visitId, ids))
      .orderBy(asc(addenda.createdAt))
  ]);
  return rows.map(({ v, type, d }) => ({
    id: v.id,
    appointmentId: v.appointmentId,
    type,
    complaint: v.complaint,
    findings: v.findings,
    diagnosis: v.diagnosis,
    plan: v.plan,
    bpSys: v.bpSys,
    bpDia: v.bpDia,
    pulse: v.pulse,
    temp: whole(v.tempTenths),
    spo2: v.spo2,
    weight: whole(v.weightTenths),
    followUpDays: v.followUpDays,
    version: v.version,
    startedAt: v.startedAt.toISOString(),
    signedAt: iso(v.signedAt),
    doctor: { nameAr: d.nameAr, nameEn: d.nameEn, licenseNo: d.licenseNo },
    prescriptions: rxRows.filter((r) => r.visitId === v.id).map(rx),
    addenda: addRows
      .filter((r) => r.a.visitId === v.id)
      .map((r) => ({
        id: r.a.id,
        body: r.a.body,
        createdAt: r.a.createdAt.toISOString(),
        authorAr: r.authorAr,
        authorEn: r.authorEn
      }))
  }));
}

export const visitsFor = (actor: Actor, patientId: string) => load(actor, and(eq(visits.patientId, patientId)));

export async function visitPage(actor: Actor, id: string): Promise<VisitPage> {
  const [visit] = await load(actor, and(eq(visits.id, id)));
  if (!visit) throw new Problem(404, "visit_missing");
  const [owner] = await actor.db.select({ patientId: visits.patientId }).from(visits).where(eq(visits.id, id));
  const patient = await getPatient(actor, owner?.patientId ?? "");
  const [known, history] = await Promise.all([
    allergiesOf(actor.db, [patient.id]),
    load(actor, and(eq(visits.patientId, patient.id), isNotNull(visits.signedAt)), 12)
  ]);
  return {
    visit,
    patient: { ...brief(patient, known.get(patient.id)), conditions: patient.conditions, note: patient.note },
    history: history.filter((h) => h.id !== id)
  };
}

/** Opens the visit for a booking, or for a patient who is here without one. */
export async function startVisit(actor: Actor, input: { appointmentId?: string; patientId?: string }) {
  return actor.db.transaction(async (tx) => {
    const now = new Date();
    const day = dayOf(now);
    const mine = eq(appointments.clinicId, actor.clinic.id);
    let [booking] = await tx
      .select()
      .from(appointments)
      .where(
        input.appointmentId
          ? and(mine, eq(appointments.id, input.appointmentId))
          : and(
              mine,
              eq(appointments.patientId, input.patientId ?? ""),
              gte(appointments.startsAt, at(day, 0)),
              lt(appointments.startsAt, at(addDays(day, 1), 0)),
              inArray(appointments.status, ["booked", "arrived", "in_visit"])
            )
      )
      .limit(1)
      .for("update");
    if (!booking) {
      if (!input.patientId) throw new Problem(404, "appointment_missing");
      await getPatient({ ...actor, db: tx as unknown as Db }, input.patientId);
      [booking] = await tx
        .insert(appointments)
        .values({
          clinicId: actor.clinic.id,
          patientId: input.patientId,
          startsAt: now,
          type: "new",
          walkIn: true,
          status: "arrived",
          arrivedAt: now
        })
        .returning();
      if (!booking) throw new Error("appointment insert returned nothing");
    }
    const [open] = await tx.select({ id: visits.id }).from(visits).where(eq(visits.appointmentId, booking.id));
    if (open) return { id: open.id };
    if (!["booked", "arrived"].includes(booking.status)) {
      throw new Problem(409, "appointment_moved_on", { status: booking.status });
    }
    if (dayOf(booking.startsAt) !== day) throw new Problem(422, "not_today");
    const [visit] = await tx
      .insert(visits)
      .values({
        clinicId: actor.clinic.id,
        patientId: booking.patientId,
        appointmentId: booking.id,
        doctorId: actor.user.id,
        complaint: booking.note
      })
      .returning({ id: visits.id });
    await tx
      .update(appointments)
      .set({ status: "in_visit", arrivedAt: booking.arrivedAt ?? now, startedAt: now, updatedAt: now })
      .where(eq(appointments.id, booking.id));
    return { id: visit?.id };
  });
}

async function openVisit(db: Db, actor: Actor, id: string): Promise<VisitRow> {
  const [row] = await db
    .select()
    .from(visits)
    .where(and(eq(visits.id, id), eq(visits.clinicId, actor.clinic.id)))
    .limit(1)
    .for("update");
  if (!row) throw new Problem(404, "visit_missing");
  if (row.signedAt) throw new Problem(409, "visit_signed");
  return row;
}

export async function saveVisit(actor: Actor, id: string, input: VisitInput) {
  const { version, temp, weight, ...rest } = input;
  const [saved] = await actor.db
    .update(visits)
    .set({ ...rest, tempTenths: tenths(temp), weightTenths: tenths(weight), version: version + 1 })
    .where(
      and(
        eq(visits.id, id),
        eq(visits.clinicId, actor.clinic.id),
        eq(visits.version, version),
        isNull(visits.signedAt)
      )
    )
    .returning({ version: visits.version });
  if (saved) return saved;
  await openVisit(actor.db, actor, id);
  throw new Problem(409, "visit_changed");
}

/** The draft prescription inside an open visit. An empty list removes it. */
export async function saveDraftRx(actor: Actor, visitId: string, input: z.output<typeof rxInput>) {
  await actor.db.transaction(async (raw) => {
    const tx = raw as unknown as Db;
    const visit = await openVisit(tx, actor, visitId);
    await tx.delete(prescriptions).where(and(eq(prescriptions.visitId, visitId), isNull(prescriptions.issuedAt)));
    if (input.items.length > 0) {
      await tx
        .insert(prescriptions)
        .values({ clinicId: actor.clinic.id, visitId, patientId: visit.patientId, ...input });
    }
  });
}

/** The fixed allergy rule, enforced here as well as on the screen. */
async function mustBeSafe(db: Db, patientId: string, input: { items: { drug: string }[]; overrideReason: string }) {
  const known = (await allergiesOf(db, [patientId])).get(patientId) ?? [];
  const stops = checkPrescription(input.items, known).filter((a) => a.level === "stop");
  if (stops.length > 0 && !input.overrideReason.trim()) throw new Problem(422, "allergy_stop", stops);
  return stops.length > 0;
}

async function nextRxNo(db: Db, clinicId: string) {
  const [row] = await db
    .update(clinics)
    .set({ nextRxNo: sql`${clinics.nextRxNo} + 1` })
    .where(eq(clinics.id, clinicId))
    .returning({ next: clinics.nextRxNo });
  return (row?.next ?? 1) - 1;
}

/** Ends the visit: locks it, numbers the prescription, and sends the patient to the desk. */
export async function signVisit(actor: Actor, id: string, version: number) {
  await actor.db.transaction(async (raw) => {
    const tx = raw as unknown as Db;
    const visit = await openVisit(tx, actor, id);
    if (visit.version !== version) throw new Problem(409, "visit_changed");
    if (!visit.diagnosis.trim()) throw new Problem(422, "invalid", { diagnosis: "required" });
    const now = new Date();
    const patient = await getPatient({ ...actor, db: tx }, visit.patientId);

    const [draft] = await tx
      .select()
      .from(prescriptions)
      .where(and(eq(prescriptions.visitId, id), isNull(prescriptions.issuedAt)));
    if (draft) {
      const overridden = await mustBeSafe(tx, visit.patientId, draft);
      await tx
        .update(prescriptions)
        .set({ rxNo: await nextRxNo(tx, actor.clinic.id), issuedAt: now, overrideReason: overridden ? draft.overrideReason : "" })
        .where(eq(prescriptions.id, draft.id));
      if (overridden) await log(actor, "allergy_overridden", `${patient.nameAr}: ${draft.overrideReason}`, tx);
    }

    await tx.update(visits).set({ signedAt: now, version: version + 1 }).where(eq(visits.id, id));
    const [booking] = await tx.select().from(appointments).where(eq(appointments.id, visit.appointmentId));
    const total = await createVisitInvoice(tx, actor, visit, patient.isCitizen, booking?.type ?? "new");
    await tx
      .update(appointments)
      .set({ status: total > 0 ? "checkout" : "done", finishedAt: total > 0 ? null : now, updatedAt: now })
      .where(eq(appointments.id, visit.appointmentId));
    await log(actor, "visit_signed", patient.nameAr, tx);
  });
}

/** For a visit opened by mistake. Only an empty one can be undone. */
export async function undoVisit(actor: Actor, id: string) {
  await actor.db.transaction(async (raw) => {
    const tx = raw as unknown as Db;
    const visit = await openVisit(tx, actor, id);
    const [draft] = await tx.select({ id: prescriptions.id }).from(prescriptions).where(eq(prescriptions.visitId, id));
    if (draft || visit.findings.trim() || visit.diagnosis.trim() || visit.plan.trim()) {
      throw new Problem(409, "visit_not_empty");
    }
    await tx.delete(visits).where(eq(visits.id, id));
    await tx
      .update(appointments)
      .set({ status: "arrived", startedAt: null, updatedAt: new Date() })
      .where(eq(appointments.id, visit.appointmentId));
  });
}

async function signedVisit(actor: Actor, id: string): Promise<VisitRow> {
  const [row] = await actor.db
    .select()
    .from(visits)
    .where(and(eq(visits.id, id), eq(visits.clinicId, actor.clinic.id)));
  if (!row) throw new Problem(404, "visit_missing");
  if (!row.signedAt) throw new Problem(409, "visit_open");
  return row;
}

export async function addAddendum(actor: Actor, visitId: string, body: string) {
  const visit = await signedVisit(actor, visitId);
  await actor.db.insert(addenda).values({ clinicId: actor.clinic.id, visitId, authorId: actor.user.id, body });
  const patient = await getPatient(actor, visit.patientId);
  await log(actor, "addendum", patient.nameAr);
}

/** A further prescription after the visit was signed. */
export async function issueRx(actor: Actor, visitId: string, input: z.output<typeof rxInput>) {
  const visit = await signedVisit(actor, visitId);
  if (input.items.length === 0) throw new Problem(422, "invalid", { items: "required" });
  return actor.db.transaction(async (raw) => {
    const tx = raw as unknown as Db;
    const patient = await getPatient({ ...actor, db: tx }, visit.patientId);
    const overridden = await mustBeSafe(tx, visit.patientId, input);
    const [row] = await tx
      .insert(prescriptions)
      .values({
        clinicId: actor.clinic.id,
        visitId,
        patientId: visit.patientId,
        ...input,
        overrideReason: overridden ? input.overrideReason : "",
        rxNo: await nextRxNo(tx, actor.clinic.id),
        issuedAt: new Date()
      })
      .returning({ id: prescriptions.id });
    if (overridden) await log(actor, "allergy_overridden", `${patient.nameAr}: ${input.overrideReason}`, tx);
    await log(actor, "rx_issued", patient.nameAr, tx);
    return { id: row?.id };
  });
}

export async function voidRx(actor: Actor, id: string, reason: string) {
  const [row] = await actor.db
    .update(prescriptions)
    .set({ voidedAt: new Date(), voidReason: reason })
    .where(
      and(
        eq(prescriptions.id, id),
        eq(prescriptions.clinicId, actor.clinic.id),
        isNotNull(prescriptions.issuedAt),
        isNull(prescriptions.voidedAt)
      )
    )
    .returning();
  if (!row) throw new Problem(404, "not_found");
  const patient = await getPatient(actor, row.patientId);
  await log(actor, "rx_voided", `${patient.nameAr}: ${reason}`);
}

export async function printRx(actor: Actor, id: string) {
  const [row] = await actor.db
    .select()
    .from(prescriptions)
    .where(and(eq(prescriptions.id, id), eq(prescriptions.clinicId, actor.clinic.id), isNotNull(prescriptions.issuedAt)));
  if (!row) throw new Problem(404, "not_found");
  const [visit] = await load(actor, and(eq(visits.id, row.visitId)));
  if (!visit) throw new Problem(404, "visit_missing");
  const patient = await getPatient(actor, row.patientId);
  const known = await allergiesOf(actor.db, [patient.id]);
  return { rx: rx(row), doctor: visit.doctor, patient: brief(patient, known.get(patient.id)) };
}

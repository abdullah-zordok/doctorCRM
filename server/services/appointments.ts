import { and, asc, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { z } from "zod";
import { canMove, HOLDS_SLOT, type PayMethod, type Status } from "../../shared/flow.js";
import type { bookingInput, rescheduleInput, walkInInput } from "../../shared/schemas.js";
import { addDays, at, dayOf, isDay, minuteOf, slotMinutes } from "../../shared/time.js";
import type { Appointment, Slot, Today } from "../../shared/types.js";
import { type Actor, type Clinic, iso, isDuplicate, Problem } from "../http.js";
import { appointments, invoices, patients, payments, visits } from "../schema.js";
import { log } from "./log.js";
import { allergiesOf, brief, getPatient } from "./patients.js";

type Row = typeof appointments.$inferSelect;

export const hoursOf = (clinic: Clinic) => ({
  days: clinic.workDays,
  shifts: clinic.shifts,
  slotMinutes: clinic.slotMinutes
});

const paidOn = sql<number>`coalesce((select sum(y.amount) from payments y where y.invoice_id = ${invoices.id} and y.voided_at is null), 0)`;

function shape(row: { a: Row; visitId: string | null; followUpDays: number | null; signedAt: Date | null; invoiceId: string | null; total: number | null; paid: number }) {
  const { a } = row;
  return {
    id: a.id,
    startsAt: a.startsAt.toISOString(),
    type: a.type,
    status: a.status,
    walkIn: a.walkIn,
    note: a.note,
    arrivedAt: iso(a.arrivedAt),
    startedAt: iso(a.startedAt),
    finishedAt: iso(a.finishedAt),
    visitId: row.visitId,
    followUpDays: row.signedAt ? row.followUpDays : null,
    invoiceId: row.invoiceId,
    due: row.total === null ? 0 : row.total - Number(row.paid)
  };
}

const columns = {
  a: appointments,
  visitId: visits.id,
  followUpDays: visits.followUpDays,
  signedAt: visits.signedAt,
  invoiceId: invoices.id,
  total: invoices.total,
  paid: paidOn
};

export async function listBetween(actor: Actor, from: Date, to: Date): Promise<Appointment[]> {
  const rows = await actor.db
    .select({ ...columns, p: patients })
    .from(appointments)
    .innerJoin(patients, eq(patients.id, appointments.patientId))
    .leftJoin(visits, eq(visits.appointmentId, appointments.id))
    .leftJoin(invoices, eq(invoices.visitId, visits.id))
    .where(and(eq(appointments.clinicId, actor.clinic.id), gte(appointments.startsAt, from), lt(appointments.startsAt, to)))
    .orderBy(asc(appointments.startsAt), asc(appointments.createdAt));
  const known = await allergiesOf(
    actor.db,
    rows.map((r) => r.p.id)
  );
  return rows.map((r) => ({ ...shape(r), patient: brief(r.p, known.get(r.p.id)) }));
}

export async function listForPatient(actor: Actor, patientId: string) {
  const rows = await actor.db
    .select(columns)
    .from(appointments)
    .leftJoin(visits, eq(visits.appointmentId, appointments.id))
    .leftJoin(invoices, eq(invoices.visitId, visits.id))
    .where(and(eq(appointments.clinicId, actor.clinic.id), eq(appointments.patientId, patientId)))
    .orderBy(desc(appointments.startsAt))
    .limit(60);
  return rows.map(shape);
}

export async function today(actor: Actor): Promise<Today> {
  const now = new Date();
  const day = dayOf(now);
  const from = at(day, 0);
  const to = at(addDays(day, 1), 0);
  const [list, collected] = await Promise.all([
    listBetween(actor, from, to),
    actor.db
      .select({ method: payments.method, amount: sql<number>`sum(${payments.amount})` })
      .from(payments)
      .where(
        and(
          eq(payments.clinicId, actor.clinic.id),
          gte(payments.createdAt, from),
          lt(payments.createdAt, to),
          sql`${payments.voidedAt} is null`
        )
      )
      .groupBy(payments.method)
  ]);
  return {
    day,
    now: now.toISOString(),
    appointments: list,
    collected: collected.map((c) => ({ method: c.method as PayMethod, amount: Number(c.amount) }))
  };
}

export async function slotsOn(actor: Actor, day: string): Promise<Slot[]> {
  if (!isDay(day)) throw new Problem(422, "invalid", { day: "date" });
  const taken = await actor.db
    .select({ startsAt: appointments.startsAt })
    .from(appointments)
    .where(
      and(
        eq(appointments.clinicId, actor.clinic.id),
        eq(appointments.walkIn, false),
        gte(appointments.startsAt, at(day, 0)),
        lt(appointments.startsAt, at(addDays(day, 1), 0)),
        inArray(appointments.status, [...HOLDS_SLOT])
      )
    );
  const busy = new Set(taken.map((t) => t.startsAt.getTime()));
  const now = Date.now();
  return slotMinutes(day, hoursOf(actor.clinic)).map((m) => {
    const start = at(day, m);
    return { startsAt: start.toISOString(), taken: busy.has(start.getTime()), past: start.getTime() <= now };
  });
}

/** The time must be one the clinic offers, still ahead, and within half a year. */
function checkSlot(clinic: Clinic, startsAt: Date) {
  const day = dayOf(startsAt);
  if (startsAt.getTime() <= Date.now()) throw new Problem(422, "slot_past");
  if (startsAt.getTime() > Date.now() + 183 * 86_400_000) throw new Problem(422, "slot_far");
  const wanted = minuteOf(startsAt);
  if (startsAt.getTime() % 60_000 !== 0 || !slotMinutes(day, hoursOf(clinic)).includes(wanted)) {
    throw new Problem(422, "slot_closed");
  }
}

async function noOtherToday(actor: Actor, patientId: string, day: string, except?: string) {
  const [other] = await actor.db
    .select({ id: appointments.id, startsAt: appointments.startsAt })
    .from(appointments)
    .where(
      and(
        eq(appointments.clinicId, actor.clinic.id),
        eq(appointments.patientId, patientId),
        gte(appointments.startsAt, at(day, 0)),
        lt(appointments.startsAt, at(addDays(day, 1), 0)),
        inArray(appointments.status, ["booked", "arrived", "in_visit"]),
        except ? sql`${appointments.id} <> ${except}` : undefined
      )
    )
    .limit(1);
  if (other) throw new Problem(409, "patient_booked", { startsAt: other.startsAt.toISOString() });
}

export async function book(actor: Actor, input: z.output<typeof bookingInput>) {
  const patient = await getPatient(actor, input.patientId);
  const startsAt = new Date(input.startsAt);
  checkSlot(actor.clinic, startsAt);
  await noOtherToday(actor, patient.id, dayOf(startsAt));
  try {
    const [row] = await actor.db
      .insert(appointments)
      .values({ clinicId: actor.clinic.id, patientId: patient.id, startsAt, type: input.type, note: input.note })
      .returning({ id: appointments.id });
    await log(actor, "booked", patient.nameAr);
    return { id: row?.id };
  } catch (error) {
    if (isDuplicate(error)) throw new Problem(409, "slot_taken");
    throw error;
  }
}

export async function walkIn(actor: Actor, input: z.output<typeof walkInInput>) {
  const patient = await getPatient(actor, input.patientId);
  const now = new Date();
  await noOtherToday(actor, patient.id, dayOf(now));
  const [row] = await actor.db
    .insert(appointments)
    .values({
      clinicId: actor.clinic.id,
      patientId: patient.id,
      startsAt: now,
      type: input.type,
      note: input.note,
      walkIn: true,
      status: "arrived",
      arrivedAt: now
    })
    .returning({ id: appointments.id });
  await log(actor, "walk_in", patient.nameAr);
  return { id: row?.id };
}

async function getAppointment(actor: Actor, id: string): Promise<Row> {
  const [row] = await actor.db
    .select()
    .from(appointments)
    .where(and(eq(appointments.id, id), eq(appointments.clinicId, actor.clinic.id)))
    .limit(1);
  if (!row) throw new Problem(404, "appointment_missing");
  return row;
}

export async function reschedule(actor: Actor, id: string, input: z.output<typeof rescheduleInput>) {
  const row = await getAppointment(actor, id);
  if (row.status !== "booked") throw new Problem(409, "appointment_moved_on", { status: row.status });
  const startsAt = input.startsAt ? new Date(input.startsAt) : row.startsAt;
  if (startsAt.getTime() !== row.startsAt.getTime()) {
    checkSlot(actor.clinic, startsAt);
    await noOtherToday(actor, row.patientId, dayOf(startsAt), id);
  }
  try {
    const [saved] = await actor.db
      .update(appointments)
      .set({ startsAt, type: input.type ?? row.type, note: input.note ?? row.note, updatedAt: new Date() })
      .where(and(eq(appointments.id, id), eq(appointments.status, "booked")))
      .returning({ id: appointments.id });
    if (!saved) throw new Problem(409, "appointment_moved_on");
  } catch (error) {
    if (isDuplicate(error)) throw new Problem(409, "slot_taken");
    throw error;
  }
}

export async function move(actor: Actor, id: string, to: Status) {
  const row = await getAppointment(actor, id);
  if (row.status === to) return;
  if (!canMove(row.status, to)) throw new Problem(409, "appointment_moved_on", { status: row.status });
  if (to === "arrived" && dayOf(row.startsAt) !== dayOf(new Date())) throw new Problem(422, "not_today");
  const now = new Date();
  try {
    // The old status is part of the condition, so two people pressing at once cannot both win.
    const [saved] = await actor.db
      .update(appointments)
      .set({
        status: to,
        arrivedAt: to === "arrived" ? now : to === "booked" ? null : row.arrivedAt,
        finishedAt: to === "done" ? now : row.finishedAt,
        updatedAt: now
      })
      .where(and(eq(appointments.id, id), eq(appointments.status, row.status)))
      .returning({ id: appointments.id });
    if (!saved) throw new Problem(409, "appointment_moved_on");
  } catch (error) {
    if (isDuplicate(error)) throw new Problem(409, "slot_taken");
    throw error;
  }
  if (to === "cancelled" || to === "no_show") {
    const [p] = await actor.db.select({ nameAr: patients.nameAr }).from(patients).where(eq(patients.id, row.patientId));
    await log(actor, to, p?.nameAr ?? "");
  }
}

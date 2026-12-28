import { and, desc, eq, gte, inArray, lt, sql } from "drizzle-orm";
import type { z } from "zod";
import type { VisitType } from "../../shared/flow.js";
import { invoiceTotals } from "../../shared/money.js";
import type { invoiceInput, paymentInput } from "../../shared/schemas.js";
import { addDays, at } from "../../shared/time.js";
import type { Invoice } from "../../shared/types.js";
import type { Db } from "../db.js";
import { type Actor, iso, Problem } from "../http.js";
import { appointments, clinics, invoices, patients, payments, users, visits } from "../schema.js";
import { log } from "./log.js";
import { allergiesOf, brief } from "./patients.js";

const FEE = {
  new: { label: "كشف", labelEn: "Consultation", field: "feeNew" },
  follow_up: { label: "مراجعة", labelEn: "Follow-up", field: "feeFollowUp" },
  procedure: { label: "إجراء", labelEn: "Procedure", field: "feeProcedure" }
} as const;

/** Called while signing a visit, inside the same transaction. Returns what the patient owes. */
export async function createVisitInvoice(
  tx: Db,
  actor: Actor,
  visit: { id: string; patientId: string },
  isCitizen: boolean,
  type: VisitType
): Promise<number> {
  const fee = FEE[type];
  const lines = [{ label: fee.label, labelEn: fee.labelEn, amount: actor.clinic[fee.field] }];
  const totals = invoiceTotals({ lines, discount: 0, vatEnabled: actor.clinic.vatEnabled, isCitizen });
  const [numbered] = await tx
    .update(clinics)
    .set({ nextInvoiceNo: sql`${clinics.nextInvoiceNo} + 1` })
    .where(eq(clinics.id, actor.clinic.id))
    .returning({ next: clinics.nextInvoiceNo });
  await tx.insert(invoices).values({
    clinicId: actor.clinic.id,
    patientId: visit.patientId,
    visitId: visit.id,
    invoiceNo: (numbered?.next ?? 1) - 1,
    lines,
    subtotal: totals.subtotal,
    discount: totals.discount,
    vat: totals.vat,
    vatPayer: totals.vatPayer,
    total: totals.total
  });
  return totals.total;
}

type Filter = { patientId?: string; id?: string; from?: string; to?: string; unpaid?: boolean };

export async function invoicesFor(actor: Actor, filter: Filter): Promise<Invoice[]> {
  const paid = sql`coalesce((select sum(y.amount) from payments y where y.invoice_id = ${invoices.id} and y.voided_at is null), 0)`;
  const rows = await actor.db
    .select({ i: invoices, p: patients })
    .from(invoices)
    .innerJoin(patients, eq(patients.id, invoices.patientId))
    .where(
      and(
        eq(invoices.clinicId, actor.clinic.id),
        filter.patientId ? eq(invoices.patientId, filter.patientId) : undefined,
        filter.id ? eq(invoices.id, filter.id) : undefined,
        filter.from ? gte(invoices.createdAt, at(filter.from, 0)) : undefined,
        filter.to ? lt(invoices.createdAt, at(addDays(filter.to, 1), 0)) : undefined,
        filter.unpaid ? sql`${invoices.total} > ${paid}` : undefined
      )
    )
    .orderBy(desc(invoices.createdAt))
    .limit(200);
  if (rows.length === 0) return [];
  const [money, known] = await Promise.all([
    actor.db
      .select({ y: payments, byAr: users.nameAr, byEn: users.nameEn })
      .from(payments)
      .innerJoin(users, eq(users.id, payments.receivedBy))
      .where(
        inArray(
          payments.invoiceId,
          rows.map((r) => r.i.id)
        )
      )
      .orderBy(payments.createdAt),
    allergiesOf(
      actor.db,
      rows.map((r) => r.p.id)
    )
  ]);
  return rows.map(({ i, p }) => {
    const list = money
      .filter((m) => m.y.invoiceId === i.id)
      .map(({ y, byAr, byEn }) => ({
        id: y.id,
        amount: y.amount,
        method: y.method,
        createdAt: y.createdAt.toISOString(),
        byAr,
        byEn,
        voidedAt: iso(y.voidedAt),
        voidReason: y.voidReason
      }));
    const total = list.reduce((sum, y) => sum + (y.voidedAt ? 0 : y.amount), 0);
    return {
      id: i.id,
      invoiceNo: i.invoiceNo,
      createdAt: i.createdAt.toISOString(),
      lines: i.lines,
      subtotal: i.subtotal,
      discount: i.discount,
      vat: i.vat,
      vatPayer: i.vatPayer,
      total: i.total,
      paid: total,
      due: i.total - total,
      visitId: i.visitId,
      patient: brief(p, known.get(p.id)),
      payments: list
    };
  });
}

export async function getInvoice(actor: Actor, id: string): Promise<Invoice> {
  const [invoice] = await invoicesFor(actor, { id });
  if (!invoice) throw new Problem(404, "invoice_missing");
  return invoice;
}

async function lockInvoice(tx: Db, actor: Actor, id: string) {
  const [invoice] = await tx
    .select()
    .from(invoices)
    .where(and(eq(invoices.id, id), eq(invoices.clinicId, actor.clinic.id)))
    .for("update");
  if (!invoice) throw new Problem(404, "invoice_missing");
  const [sum] = await tx
    .select({ paid: sql<number>`coalesce(sum(${payments.amount}), 0)` })
    .from(payments)
    .where(and(eq(payments.invoiceId, id), sql`${payments.voidedAt} is null`));
  return { invoice, paid: Number(sum?.paid ?? 0) };
}

/** Paid in full means the patient can go: the day moves them to finished. */
async function settle(tx: Db, visitId: string | null) {
  if (!visitId) return;
  const [visit] = await tx.select({ appointmentId: visits.appointmentId }).from(visits).where(eq(visits.id, visitId));
  if (!visit) return;
  const now = new Date();
  await tx
    .update(appointments)
    .set({ status: "done", finishedAt: now, updatedAt: now })
    .where(and(eq(appointments.id, visit.appointmentId), eq(appointments.status, "checkout")));
}

export async function editInvoice(actor: Actor, id: string, input: z.output<typeof invoiceInput>) {
  await actor.db.transaction(async (raw) => {
    const tx = raw as unknown as Db;
    const { invoice, paid } = await lockInvoice(tx, actor, id);
    if (paid > 0) throw new Problem(409, "invoice_has_payments");
    const [patient] = await tx.select().from(patients).where(eq(patients.id, invoice.patientId));
    const totals = invoiceTotals({
      ...input,
      vatEnabled: invoice.vatPayer !== "none",
      isCitizen: patient?.isCitizen ?? false
    });
    if (input.discount > totals.subtotal) throw new Problem(422, "invalid", { discount: "range" });
    await tx
      .update(invoices)
      .set({
        lines: input.lines,
        subtotal: totals.subtotal,
        discount: totals.discount,
        vat: totals.vat,
        vatPayer: totals.vatPayer,
        total: totals.total
      })
      .where(eq(invoices.id, id));
    if (totals.total === 0) await settle(tx, invoice.visitId);
    await log(actor, "invoice_edited", `${patient?.nameAr ?? ""} (${invoice.invoiceNo})`, tx);
  });
}

export async function pay(actor: Actor, invoiceId: string, input: z.output<typeof paymentInput>) {
  await actor.db.transaction(async (raw) => {
    const tx = raw as unknown as Db;
    const { invoice, paid } = await lockInvoice(tx, actor, invoiceId);
    const [again] = await tx.select({ id: payments.id }).from(payments).where(eq(payments.id, input.requestId));
    if (again) return;
    const due = invoice.total - paid;
    if (input.amount > due) throw new Problem(422, "over_due", { due });
    await tx.insert(payments).values({
      id: input.requestId,
      clinicId: actor.clinic.id,
      invoiceId,
      amount: input.amount,
      method: input.method,
      receivedBy: actor.user.id
    });
    if (input.amount === due) await settle(tx, invoice.visitId);
    const [patient] = await tx.select({ nameAr: patients.nameAr }).from(patients).where(eq(patients.id, invoice.patientId));
    await log(actor, "paid", `${patient?.nameAr ?? ""}: ${input.amount / 100}`, tx);
  });
}

export async function voidPayment(actor: Actor, id: string, reason: string) {
  const [row] = await actor.db
    .update(payments)
    .set({ voidedAt: new Date(), voidedBy: actor.user.id, voidReason: reason })
    .where(and(eq(payments.id, id), eq(payments.clinicId, actor.clinic.id), sql`${payments.voidedAt} is null`))
    .returning();
  if (!row) throw new Problem(404, "not_found");
  await log(actor, "payment_voided", `${row.amount / 100}: ${reason}`);
}

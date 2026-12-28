import { randomUUID } from "node:crypto";
import { and, eq, inArray, lt } from "drizzle-orm";
import type { PayMethod, Role, Status, VisitType } from "../../shared/flow.js";
import { invoiceTotals } from "../../shared/money.js";
import { foldArabic, foldName } from "../../shared/text.js";
import { addDays, at, dayOf, minuteOf, slotMinutes, toHHMM, weekday, type WorkingHours } from "../../shared/time.js";
import type { Db } from "../db.js";
import { addenda, allergies, appointments, clinics, events, invoices, patients, payments, prescriptions, users, visits } from "../schema.js";
import { DEMO_PATIENTS, EPISODES } from "./demo-data.js";

export const DEMO_HOURS = 24;
const FEES = { new: 20_000, follow_up: 8_000, procedure: 35_000 } as const;
const LABEL = { new: ["كشف", "Consultation"], follow_up: ["مراجعة", "Follow-up"], procedure: ["إجراء", "Procedure"] } as const;

/** Small repeatable generator, so every demo tells the same story. */
function dice(seed: number) {
  let s = seed;
  const next = () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
  return { int: (from: number, to: number) => from + Math.floor(next() * (to - from + 1)), chance: (p: number) => next() < p };
}

/** An open shift around the visitor's own time of day, so the clinic is always in the middle of its work. */
export function demoHours(now: Date): WorkingHours {
  const hour = Math.floor(minuteOf(now) / 60);
  const start = Math.max(0, hour - 3);
  const end = Math.min(24, Math.max(hour + 5, start + 6));
  const off = weekday(dayOf(now)) === 5 ? 6 : 5;
  return {
    days: [0, 1, 2, 3, 4, 5, 6].filter((d) => d !== off),
    shifts: [[toHHMM(start * 60), toHHMM(end * 60)]],
    slotMinutes: 20
  };
}

type Tables = {
  appointments: (typeof appointments.$inferInsert)[];
  visits: (typeof visits.$inferInsert)[];
  prescriptions: (typeof prescriptions.$inferInsert)[];
  invoices: (typeof invoices.$inferInsert)[];
  payments: (typeof payments.$inferInsert)[];
};

export async function createDemo(db: Db, now = new Date()) {
  const clinicId = randomUUID();
  const doctorId = randomUUID();
  const receptionId = randomUUID();
  const roll = dice(7);
  const hours = demoHours(now);
  const today = dayOf(now);
  const minutesAgo = (m: number) => new Date(now.getTime() - m * 60_000);
  const plus = (date: Date, m: number) => new Date(date.getTime() + m * 60_000);
  let rxNo = 311;
  let invoiceNo = 540;

  const people = DEMO_PATIENTS.map((p, i) => ({ ...p, id: randomUUID(), fileNo: 1001 + i, turn: 0 }));
  const out: Tables = { appointments: [], visits: [], prescriptions: [], invoices: [], payments: [] };
  const person = (i: number) => people[i % people.length]!;

  /** A visit that already happened, with its papers. */
  function past(i: number, slot: Date, options: { walkIn?: boolean; pay?: "full" | "part" | "none"; status?: Status; wait?: number } = {}) {
    const p = person(i);
    const list = EPISODES[p.tag];
    const episode = list[p.turn % list.length]!;
    const type: VisitType = p.turn > 0 && roll.chance(0.35) ? "follow_up" : roll.chance(0.08) ? "procedure" : "new";
    p.turn += 1;
    const appointmentId = randomUUID();
    const visitId = randomUUID();
    const arrivedAt = plus(slot, -roll.int(2, 9));
    const startedAt = plus(arrivedAt, options.wait ?? roll.int(6, 24));
    const signedAt = plus(startedAt, roll.int(8, 15));
    const pay = options.pay ?? (roll.chance(0.93) ? "full" : "none");
    out.appointments.push({
      id: appointmentId, clinicId, patientId: p.id, startsAt: slot, type, walkIn: options.walkIn ?? false,
      status: options.status ?? "done", arrivedAt, startedAt, finishedAt: options.status === "checkout" ? null : plus(signedAt, 4), createdAt: plus(slot, -2880)
    });
    out.visits.push({
      id: visitId, clinicId, patientId: p.id, appointmentId, doctorId,
      complaint: episode.complaint, findings: episode.findings, diagnosis: episode.diagnosis, plan: episode.plan,
      bpSys: episode.bp?.[0] ?? null, bpDia: episode.bp?.[1] ?? null, tempTenths: episode.temp ? Math.round(episode.temp * 10) : null,
      spo2: episode.spo2 ?? null, followUpDays: episode.followUp ?? null, startedAt, signedAt, version: 3
    });
    if (episode.rx) {
      out.prescriptions.push({
        id: randomUUID(), clinicId, visitId, patientId: p.id, rxNo: rxNo++, issuedAt: signedAt, createdAt: signedAt,
        items: episode.rx.map((item) => ({ ...item, note: "" }))
      });
    }
    const [label, labelEn] = LABEL[type];
    const lines = [{ label, labelEn, amount: FEES[type] }];
    const totals = invoiceTotals({ lines, discount: 0, vatEnabled: true, isCitizen: p.citizen !== false });
    const invoiceId = randomUUID();
    out.invoices.push({ id: invoiceId, clinicId, patientId: p.id, visitId, invoiceNo: invoiceNo++, lines, ...{ subtotal: totals.subtotal, discount: 0, vat: totals.vat, vatPayer: totals.vatPayer, total: totals.total }, createdAt: signedAt });
    if (pay !== "none") {
      const pick = roll.int(1, 10);
      const method: PayMethod = pick <= 6 ? "mada" : pick <= 8 ? "cash" : pick === 9 ? "card" : "transfer";
      out.payments.push({ id: randomUUID(), clinicId, invoiceId, amount: pay === "part" ? totals.total / 2 : totals.total, method, receivedBy: receptionId, createdAt: plus(signedAt, 3) });
    }
  }

  // The last month.
  let turn = 1;
  for (let back = 32; back >= 1; back--) {
    const day = addDays(today, -back);
    const free = slotMinutes(day, hours);
    if (free.length === 0) continue;
    const n = roll.int(3, 6);
    for (let k = 0; k < n; k++) {
      const minute = free[Math.floor((k * free.length) / n)]!;
      // Noura's story is told on purpose below, so she is not picked at random.
      const i = 1 + (turn++ % (people.length - 1));
      if (roll.chance(0.09)) {
        out.appointments.push({ id: randomUUID(), clinicId, patientId: person(i).id, startsAt: at(day, minute), type: "new", status: "no_show", createdAt: at(addDays(day, -3), minute) });
      } else past(i, at(day, minute));
    }
  }
  past(0, at(addDays(today, -78), slotMinutes(addDays(today, -78), { ...hours, days: [0, 1, 2, 3, 4, 5, 6] })[4]!), { pay: "full", walkIn: true });
  past(0, at(addDays(today, -26), slotMinutes(addDays(today, -26), { ...hours, days: [0, 1, 2, 3, 4, 5, 6] })[6]!), { pay: "full", walkIn: true });

  // Today, built around this very minute.
  const base = Math.floor(minuteOf(now) / 20);
  const slotAt = (offset: number) => (base + offset >= 0 && base + offset < 72 ? at(today, (base + offset) * 20) : null);
  const booked = (offset: number, i: number, type: VisitType, status: Status, note = "", arrived?: number) => {
    const startsAt = slotAt(offset);
    if (startsAt) out.appointments.push({ id: randomUUID(), clinicId, patientId: person(i).id, startsAt, type, status, note, arrivedAt: arrived === undefined ? null : minutesAgo(arrived), createdAt: minutesAgo(2000) });
  };
  const earlier = (offset: number, i: number, options: Parameters<typeof past>[2]) => {
    const slot = slotAt(offset);
    if (slot) past(i, slot, options);
  };
  earlier(-7, 11, { pay: "full", wait: 9 });
  earlier(-6, 5, { pay: "full", wait: 12 });
  booked(-5, 12, "new", "no_show");
  earlier(-4, 15, { pay: "part", wait: 14 });
  earlier(-2, 8, { pay: "none", status: "checkout", wait: 7 });
  booked(0, 0, "new", "arrived", "ألم بالحلق وحرارة من يومين", 14);
  booked(-1, 1, "follow_up", "arrived", "متابعة الضغط", 9);
  out.appointments.push({ id: randomUUID(), clinicId, patientId: person(7).id, startsAt: minutesAgo(4), type: "new", status: "arrived", walkIn: true, note: "كحة", arrivedAt: minutesAgo(4) });
  booked(1, 3, "follow_up", "booked", "نتائج التحاليل");
  booked(2, 9, "new", "booked");
  booked(4, 10, "follow_up", "booked", "مراجعة الربو");
  booked(5, 13, "new", "booked");
  booked(7, 6, "follow_up", "booked", "متابعة الضغط");
  booked(8, 17, "new", "booked");

  // The coming week.
  for (let ahead = 1; ahead <= 9; ahead++) {
    const day = addDays(today, ahead);
    const free = slotMinutes(day, hours);
    const n = Math.min(free.length, ahead === 1 ? 7 : roll.int(2, 5));
    for (let k = 0; k < n; k++) {
      const minute = free[Math.floor(((k + 0.4) * free.length) / n)]!;
      out.appointments.push({ id: randomUUID(), clinicId, patientId: person(2 + ahead * 3 + k).id, startsAt: at(day, minute), type: roll.chance(0.5) ? "follow_up" : "new", status: "booked" });
    }
  }

  const expiresAt = new Date(now.getTime() + DEMO_HOURS * 3_600_000);
  await db.transaction(async (tx) => {
    await tx.insert(clinics).values({
      id: clinicId, nameAr: "عيادة رِفق لطب الأسرة", nameEn: "Rifq Family Clinic", specialtyAr: "طب الأسرة", specialtyEn: "Family medicine",
      phone: "011 000 0000", addressAr: "حي الياسمين، الرياض", addressEn: "Al Yasmin, Riyadh",
      workDays: hours.days, shifts: hours.shifts, slotMinutes: hours.slotMinutes,
      feeNew: FEES.new, feeFollowUp: FEES.follow_up, feeProcedure: FEES.procedure,
      nextFileNo: 1001 + people.length, nextRxNo: rxNo, nextInvoiceNo: invoiceNo, isDemo: true, expiresAt
    });
    await tx.insert(users).values([
      { id: doctorId, clinicId, role: "doctor", nameAr: "د. سلمى الأحمدي", nameEn: "Dr. Salma Alahmadi", email: `doctor-${clinicId}@demo.invalid`, passwordHash: "-", licenseNo: "تجريبي-0000" },
      { id: receptionId, clinicId, role: "reception", nameAr: "أمل الحازمي", nameEn: "Amal Alhazmi", email: `reception-${clinicId}@demo.invalid`, passwordHash: "-" }
    ]);
    await tx.insert(patients).values(
      people.map((p, i) => {
        const phone = `+96650000${String(100 + p.phone).padStart(4, "0")}`;
        return {
          id: p.id, clinicId, fileNo: p.fileNo, nameAr: p.nameAr, nameEn: p.nameEn, phone, gender: p.gender, birthDate: p.birth,
          isCitizen: p.citizen !== false, conditions: p.conditions ?? [], note: p.note ?? "",
          foldedName: foldName(p.nameAr),
          searchText: [foldName(p.nameAr), foldArabic(p.nameEn), p.fileNo, `0${phone.slice(4)}`, phone.slice(1)].join(" "),
          createdAt: minutesAgo((i < 16 ? 90 + i * 11 : 22 - i) * 1440 + (i < 16 ? 0 : 60))
        };
      })
    );
    await tx.insert(allergies).values(people.flatMap((p) => (p.allergy ? [{ ...p.allergy, clinicId, patientId: p.id }] : [])));
    await tx.insert(appointments).values(out.appointments);
    await tx.insert(visits).values(out.visits);
    await tx.insert(prescriptions).values(out.prescriptions);
    await tx.insert(invoices).values(out.invoices);
    await tx.insert(payments).values(out.payments);
  });
  return { clinicId, doctorId, receptionId, expiresAt };
}

export async function demoUser(db: Db, clinicId: string, role: Role) {
  const [user] = await db.select({ id: users.id }).from(users).where(and(eq(users.clinicId, clinicId), eq(users.role, role))).limit(1);
  return user?.id ?? null;
}

export async function deleteClinics(db: Db, ids: string[]) {
  if (ids.length === 0) return;
  await db.transaction(async (tx) => {
    // Rows that point at staff go first; the rest follows the clinic.
    await tx.delete(payments).where(inArray(payments.clinicId, ids));
    await tx.delete(addenda).where(inArray(addenda.clinicId, ids));
    await tx.delete(events).where(inArray(events.clinicId, ids));
    await tx.delete(visits).where(inArray(visits.clinicId, ids));
    await tx.delete(clinics).where(inArray(clinics.id, ids));
  });
}

export async function clearExpiredDemos(db: Db) {
  const old = await db.select({ id: clinics.id }).from(clinics).where(and(eq(clinics.isDemo, true), lt(clinics.expiresAt, new Date()))).limit(20);
  await deleteClinics(db, old.map((c) => c.id));
}

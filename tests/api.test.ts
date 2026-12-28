import { randomUUID } from "node:crypto";
import { eq } from "drizzle-orm";
import { beforeAll, describe, expect, it } from "vitest";
import type { Today } from "../shared/types.js";
import { hashPassword } from "../server/auth.js";
import type { Db } from "../server/db.js";
import { clinics, counters, users } from "../server/schema.js";
import { clearExpiredDemos, createDemo } from "../server/services/demo.js";
import { browser, demo, freeSlot, freshDb, PERSON } from "./client.js";

let db: Db;
beforeAll(async () => {
  db = await freshDb();
});

const VISIT = { complaint: "ألم بالحلق", findings: "احتقان", diagnosis: "التهاب حلق", plan: "راحة", bpSys: 120, bpDia: 80, pulse: 72, temp: 37.4, spo2: 99, weight: 61.5, followUpDays: 7 };
const RX = (drug: string) => ({ items: [{ drug, form: "500 mg", dose: "حبة", times: "3 مرات", days: "5 أيام", note: "" }], advice: "" });
const waiting = (t: Today) => t.appointments.filter((a) => a.status === "arrived");

describe("access", () => {
  it("shows nothing without signing in, and nothing to other sites", async () => {
    const b = browser();
    expect((await b.get("/me")).body).toBeNull();
    for (const path of ["/today", "/patients", "/invoices", "/reports", "/staff"]) expect((await b.get(path)).status).toBe(401);
    expect((await b.post("/demo", { role: "doctor" }, { "x-rifq": "" })).status).toBe(403);
  });

  it("keeps two clinics apart", async () => {
    const [mine, theirs] = [await demo(), await demo()];
    const patient = (await theirs.get("/patients")).body.items[0];
    const day: Today = (await theirs.get("/today")).body;
    expect((await mine.get(`/patients/${patient.id}`)).status).toBe(404);
    expect((await mine.put(`/patients/${patient.id}`, { ...PERSON })).status).toBe(404);
    expect((await mine.post("/visits", { appointmentId: waiting(day)[0]!.id })).status).toBe(404);
    expect((await mine.post("/visits", { patientId: patient.id })).status).toBe(404);
    expect((await mine.post(`/appointments/${waiting(day)[0]!.id}/move`, { to: "no_show" })).status).toBe(404);
    expect((await mine.post("/appointments", { patientId: patient.id, startsAt: await freeSlot(mine), type: "new" })).status).toBe(404);
    const bill = day.appointments.find((a) => a.invoiceId)!;
    expect((await mine.get(`/invoices/${bill.invoiceId}`)).status).toBe(404);
    expect((await mine.post(`/invoices/${bill.invoiceId}/payments`, { amount: 100, method: "cash", requestId: randomUUID() })).status).toBe(404);
  });

  it("keeps medical notes from the receptionist", async () => {
    const b = await demo("reception");
    const day: Today = (await b.get("/today")).body;
    const seen = day.appointments.find((a) => a.visitId)!;
    expect((await b.get(`/visits/${seen.visitId}`)).status).toBe(403);
    expect((await b.post("/visits", { appointmentId: waiting(day)[0]!.id })).status).toBe(403);
    const noura = (await b.get("/patients?q=نوره العتيبي")).body.items[0];
    const file = (await b.get(`/patients/${noura.id}`)).body;
    expect(file.visits).toEqual([]);
    expect(file.patient.conditions).toEqual([]);
    expect(file.patient.allergies[0].substance).toBe("البنسلين");
    expect(JSON.stringify(file)).not.toMatch(/diagnosis|التهاب/);
    for (const path of ["/reports", "/staff", "/events"]) expect((await b.get(path)).status).toBe(403);
    expect((await b.delete(`/patients/${noura.id}/allergies/${noura.allergies[0].id}`)).status).toBe(403);
  });

  it("ends the session on sign-out, even for a copied cookie", async () => {
    const b = await demo();
    const copied = b.cookie;
    await b.post("/auth/logout");
    b.cookie = copied;
    expect((await b.get("/today")).status).toBe(401);
  });

  it("signs in with a password, limits guessing, and cuts off a disabled account", async () => {
    const owner = await demo();
    const clinicId = (await owner.get("/me")).body.clinic.id;
    expect((await owner.post("/staff", { nameAr: "نوف", email: "Nouf@Example.com", password: "short" })).body.data).toEqual({ password: "password" });
    expect((await owner.post("/staff", { nameAr: "نوف", email: "Nouf@Example.com", password: "long-enough-1" })).status).toBe(201);
    expect((await owner.post("/staff", { nameAr: "نوف", email: "nouf@example.com", password: "long-enough-1" })).status).toBe(409);
    const nouf = browser();
    expect((await nouf.post("/auth/login", { email: "nouf@example.com", password: "wrong" })).body.code).toBe("wrong_login");
    expect((await nouf.post("/auth/login", { email: "nouf@example.com", password: "long-enough-1" })).status).toBe(200);
    expect((await nouf.get("/me")).body).toMatchObject({ user: { role: "reception" }, clinic: { id: clinicId } });
    const member = (await owner.get("/staff")).body.find((s: { nameAr: string }) => s.nameAr === "نوف");
    await owner.post(`/staff/${member.id}/active`, { active: false });
    expect((await nouf.get("/today")).status).toBe(401);
    expect((await nouf.post("/auth/login", { email: "nouf@example.com", password: "long-enough-1" })).status).toBe(401);
    let last = 0;
    for (let i = 0; i < 12; i++) last = (await browser().post("/auth/login", { email: "x@example.com", password: "nope" })).status;
    expect(last).toBe(429);
    await db.delete(counters);
  });
});

describe("patients", () => {
  it("cleans the phone, refuses bad input and duplicates, and allows a shared family phone", async () => {
    const b = await demo("reception");
    const bad = await b.post("/patients", { ...PERSON, phone: "abc", nameAr: " ", birthDate: "2090-01-01" });
    expect(bad.status).toBe(422);
    expect(bad.body.data).toEqual({ phone: "phone", nameAr: "required", birthDate: "date" });
    const made = await b.post("/patients", { ...PERSON, conditions: ["ربو"], allergies: [{ substance: "البنسلين", cls: "penicillin" }] });
    expect(made.status).toBe(201);
    expect(made.body).toMatchObject({ phone: "+966555123456", fileNo: 1023, allergies: [{ cls: "penicillin" }] });
    const twice = await b.post("/patients", { ...PERSON, nameAr: "ساره احمد التجربه", phone: "+966 55 512 3456" });
    expect(twice).toMatchObject({ status: 409, body: { code: "patient_exists", data: { id: made.body.id } } });
    expect((await b.post("/patients", { ...PERSON, nameAr: "يوسف أحمد التجربة" })).status).toBe(201);
    expect((await b.get(`/patients/${made.body.id}`)).body.family).toHaveLength(1);
  });

  it("finds people by name spelling, file number and phone", async () => {
    const b = await demo();
    const find = async (q: string) => (await b.get(`/patients?q=${encodeURIComponent(q)}`)).body.items.map((p: { nameEn: string }) => p.nameEn);
    expect(await find("ابراهيم")).toEqual(["Ibrahim Saleh Alghamdi"]);
    expect(await find("الغامدي إبراهيم")).toEqual(["Ibrahim Saleh Alghamdi"]);
    expect(await find("عبد الرحمن")).toEqual(["Abdulrahman Ali Alzahrani"]);
    expect(await find("1001")).toEqual(["Noura Saad Alotaibi"]);
    expect((await find("0500000101")).length).toBe(2);
    expect(await find("%")).toHaveLength(22);
    expect(await find("لا أحد بهذا الاسم")).toEqual([]);
  });
});

describe("booking", () => {
  it("lists each patient's own last visit, next booking and debt", async () => {
    const b = await demo("reception");
    type Row = { id: string; fileNo: number; lastVisit: string | null; nextAppointment: string | null; due: number };
    const rows: Row[] = (await b.get("/patients")).body.items;
    expect(rows.find((r) => r.fileNo === 1001)?.lastVisit).toBeTruthy();
    expect(rows.some((r) => r.nextAppointment)).toBe(true);
    const owed = new Map<string, number>();
    for (const bill of (await b.get("/invoices?unpaid=1")).body) owed.set(bill.patient.id, (owed.get(bill.patient.id) ?? 0) + bill.due);
    expect(owed.size).toBeGreaterThan(0);
    for (const row of rows) expect(row.due).toBe(owed.get(row.id) ?? 0);
  });

  it("books once per time and only when the clinic is open and ahead of us", async () => {
    const b = await demo("reception");
    const [first, second] = (await b.get("/patients?q=شهد")).body.items.concat((await b.get("/patients?q=أسماء")).body.items);
    const startsAt = await freeSlot(b, 3);
    const both = await Promise.all([
      b.post("/appointments", { patientId: first.id, startsAt, type: "new" }),
      b.post("/appointments", { patientId: second.id, startsAt, type: "new" })
    ]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    const refuse = async (when: string) => (await b.post("/appointments", { patientId: first.id, startsAt: when, type: "new" })).body.code;
    expect(await refuse("2001-01-01T10:00:00Z")).toBe("slot_past");
    expect(await refuse(new Date(new Date(startsAt).getTime() + 7 * 60_000).toISOString())).toBe("slot_closed");
    expect(await refuse("2032-01-01T10:00:00Z")).toBe("slot_far");
    expect((await b.post("/appointments", { patientId: first.id, startsAt: "abc", type: "new" })).status).toBe(422);
    expect((await b.get("/appointments?from=abc")).status).toBe(422);
  });

  it("frees the time when a booking is cancelled, and moves a booking", async () => {
    const b = await demo("reception");
    const p = (await b.get("/patients?q=بندر")).body.items[0];
    const q = (await b.get("/patients?q=وفاء")).body.items[0];
    const [one, two] = [await freeSlot(b, 2), await freeSlot(b, 4)];
    const made = (await b.post("/appointments", { patientId: p.id, startsAt: one, type: "new" })).body;
    expect((await b.patch(`/appointments/${made.id}`, { startsAt: two })).status).toBe(200);
    expect((await b.post("/appointments", { patientId: q.id, startsAt: one, type: "new" })).status).toBe(201);
    expect((await b.post(`/appointments/${made.id}/move`, { to: "arrived" })).body.code).toBe("not_today");
    expect((await b.post(`/appointments/${made.id}/move`, { to: "cancelled" })).status).toBe(200);
    expect((await b.post(`/appointments/${made.id}/move`, { to: "booked" })).status).toBe(409);
  });

  it("does not let a patient be in the clinic twice on one day", async () => {
    const b = await demo("reception");
    const day: Today = (await b.get("/today")).body;
    const here = waiting(day)[0]!;
    expect((await b.post("/walk-ins", { patientId: here.patient.id, type: "new" })).body.code).toBe("patient_booked");
  });
});

describe("a full visit", () => {
  it("goes from waiting to signed to paid", async () => {
    const b = await demo("doctor");
    const day: Today = (await b.get("/today")).body;
    const noura = waiting(day).find((a) => a.patient.nameEn.startsWith("Noura"))!;
    const { id } = (await b.post("/visits", { appointmentId: noura.id })).body;
    expect((await b.post("/visits", { appointmentId: noura.id })).body.id).toBe(id);
    expect((await b.get("/today")).body.appointments.find((a: { id: string }) => a.id === noura.id).status).toBe("in_visit");

    const page = (await b.get(`/visits/${id}`)).body;
    expect(page.visit.complaint).toBe("ألم بالحلق وحرارة من يومين");
    expect(page.history.length).toBeGreaterThanOrEqual(2);

    const saved = await b.patch(`/visits/${id}`, { version: 1, ...VISIT });
    expect(saved.body.version).toBe(2);
    expect((await b.patch(`/visits/${id}`, { version: 1, ...VISIT, diagnosis: "قديم" })).body.code).toBe("visit_changed");
    expect((await b.patch(`/visits/${id}`, { version: 2, ...VISIT, temp: 370 })).status).toBe(422);

    await b.put(`/visits/${id}/draft-rx`, RX("Amoxicillin"));
    expect((await b.post(`/visits/${id}/sign`, { version: 2 })).body.code).toBe("allergy_stop");
    await b.put(`/visits/${id}/draft-rx`, RX("Azithromycin"));
    expect((await b.post(`/visits/${id}/undo`)).body.code).toBe("visit_not_empty");
    expect((await b.post(`/visits/${id}/sign`, { version: 2 })).status).toBe(200);
    expect((await b.patch(`/visits/${id}`, { version: 3, ...VISIT })).body.code).toBe("visit_signed");
    expect((await b.put(`/visits/${id}/draft-rx`, RX("Ibuprofen"))).body.code).toBe("visit_signed");
    expect((await b.post(`/visits/${id}/sign`, { version: 3 })).body.code).toBe("visit_signed");

    const after = (await b.get(`/visits/${id}`)).body.visit;
    expect(after).toMatchObject({ temp: 37.4, weight: 61.5, bpSys: 120, prescriptions: [{ items: [{ drug: "Azithromycin" }] }] });
    expect(after.prescriptions[0].rxNo).toBeGreaterThan(300);
    expect((await b.get(`/prescriptions/${after.prescriptions[0].id}`)).body.patient.nameEn).toMatch(/^Noura/);

    await b.post(`/visits/${id}/addenda`, { body: "اتصلت المريضة، تحسنت" });
    expect((await b.post(`/visits/${id}/prescriptions`, RX("Augmentin"))).body.code).toBe("allergy_stop");
    const forced = await b.post(`/visits/${id}/prescriptions`, { ...RX("Augmentin"), overrideReason: "اختبار حساسية سلبي" });
    expect(forced.status).toBe(201);
    await b.post(`/prescriptions/${forced.body.id}/void`, { reason: "كتبت بالخطأ" });
    expect((await b.post(`/prescriptions/${forced.body.id}/void`, { reason: "مرة ثانية" })).status).toBe(404);
    const final = (await b.get(`/visits/${id}`)).body.visit;
    expect(final.addenda[0].body).toContain("تحسنت");
    expect(final.prescriptions[1]).toMatchObject({ voidReason: "كتبت بالخطأ", overrideReason: "اختبار حساسية سلبي" });

    const now: Today = (await b.get("/today")).body;
    const row = now.appointments.find((a) => a.id === noura.id)!;
    expect(row).toMatchObject({ status: "checkout", due: 20_000, followUpDays: VISIT.followUpDays });
    await b.post("/demo/switch", { role: "reception" });
    const pay = (amount: number, requestId = randomUUID()) => b.post(`/invoices/${row.invoiceId}/payments`, { amount, method: "mada", requestId });
    expect((await pay(25_000)).body).toEqual({ code: "over_due", data: { due: 20_000 } });
    const once = randomUUID();
    expect((await pay(5_000, once)).status).toBe(201);
    expect((await pay(5_000, once)).status).toBe(201);
    let bill = (await b.get(`/invoices/${row.invoiceId}`)).body;
    expect(bill).toMatchObject({ paid: 5_000, due: 15_000, vat: 3_000, vatPayer: "state" });
    expect((await b.put(`/invoices/${row.invoiceId}`, { lines: [{ label: "كشف", amount: 100 }], discount: 0 })).body.code).toBe("invoice_has_payments");
    await pay(15_000);
    expect((await b.get("/today")).body.appointments.find((a: { id: string }) => a.id === noura.id).status).toBe("done");
    await b.post(`/payments/${bill.payments[0].id}/void`, { reason: "طريقة دفع خطأ" });
    bill = (await b.get(`/invoices/${row.invoiceId}`)).body;
    expect(bill).toMatchObject({ paid: 15_000, due: 5_000 });
    expect(bill.payments).toHaveLength(2);
  });

  it("does not sign out a request that was on its way when the role changed", async () => {
    const b = await demo("doctor");
    const before = b.cookie;
    await b.post("/demo/switch", { role: "reception" });
    expect((await b.get("/me")).body.user.role).toBe("reception");
    b.cookie = before;
    expect((await b.get("/today")).status).toBe(200);
  });

  it("charges VAT to a non-citizen and lets a visit opened by mistake be undone", async () => {
    const b = await demo("doctor");
    const iqbal = (await b.get("/patients?q=ماريا")).body.items[0];
    const { id } = (await b.post("/visits", { patientId: iqbal.id })).body;
    expect((await b.post(`/visits/${id}/undo`)).status).toBe(200);
    expect((await b.get(`/visits/${id}`)).status).toBe(404);
    const again = (await b.post("/visits", { patientId: iqbal.id })).body.id;
    expect((await b.post(`/visits/${again}/sign`, { version: 1 })).body.data).toEqual({ diagnosis: "required" });
    await b.patch(`/visits/${again}`, { version: 1, ...VISIT });
    await b.post(`/visits/${again}/sign`, { version: 2 });
    const file = (await b.get(`/patients/${iqbal.id}`)).body;
    expect(file.invoices[0]).toMatchObject({ vat: 3_000, vatPayer: "patient", total: 23_000 });
  });
});

describe("the clinic", () => {
  it("saves settings, checks the hours, and reports real numbers", async () => {
    const b = await demo("doctor");
    const { clinic } = (await b.get("/me")).body;
    const { id: _id, isDemo: _demo, expiresAt: _end, ...settings } = clinic;
    expect((await b.put("/clinic", { ...settings, shifts: [["17:00", "09:00"]] })).body.data).toEqual({ "shifts.0": "shift_order" });
    expect((await b.put("/clinic", { ...settings, nameAr: "عيادة جديدة", feeNew: 25_000 })).status).toBe(200);
    expect((await b.get("/me")).body.clinic).toMatchObject({ nameAr: "عيادة جديدة", feeNew: 25_000, isDemo: true });
    const r = (await b.get("/reports?days=30")).body;
    expect(r.days).toHaveLength(30);
    expect(r.visits).toBeGreaterThan(60);
    expect(r.collected).toBe(r.methods.reduce((n: number, m: { amount: number }) => n + m.amount, 0));
    expect(r.waitMinutes).toBeGreaterThan(4);
    expect(r.noShow).toBeGreaterThan(0);
    expect((await b.get("/events")).body[0].action).toBe("clinic_edited");
  });

  it("makes a lively demo at any hour and deletes it when its day is over", async () => {
    for (const time of ["2026-12-29T21:05:00Z", "2026-12-29T20:50:00Z", "2027-01-01T09:00:00Z", "2026-12-29T14:00:00Z"]) {
      const made = await createDemo(db, new Date(time));
      expect(made.clinicId).toBeTruthy();
    }
    await db.update(clinics).set({ expiresAt: new Date(Date.now() - 1000) });
    await db.insert(clinics).values({ nameAr: "حقيقية", nameEn: "Real", workDays: [0], shifts: [["09:00", "12:00"]], feeNew: 1, feeFollowUp: 1, feeProcedure: 1 });
    for (let i = 0; i < 3; i++) await clearExpiredDemos(db);
    const left = await db.select({ nameEn: clinics.nameEn }).from(clinics);
    expect(left).toEqual([{ nameEn: "Real" }]);
    expect(await db.select().from(users)).toEqual([]);
    expect(await hashPassword("a")).not.toBe(await hashPassword("a"));
    expect(await db.select().from(users).where(eq(users.role, "doctor"))).toEqual([]);
  });
});

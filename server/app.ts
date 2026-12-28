import { Hono } from "hono";
import { secureHeaders } from "hono/secure-headers";
import { eq } from "drizzle-orm";
import { addDays, dayOf, isDay, at } from "../shared/time.js";
import {
  addendumInput, allergyInput, assistantInput, bookingInput, clinicInput, demoInput, invoiceInput, loginInput, moveInput,
  newPatientInput, patientInput, paymentInput, reasonInput, rescheduleInput, rxInput, staffInput, tidyInput, visitInput, walkInInput
} from "../shared/schemas.js";
import { z } from "zod";
import { aiReady } from "./ai.js";
import { callerKey, doctorOnly, endSession, findActor, signedIn, startSession, switchSession, verifyPassword } from "./auth.js";
import { getDb } from "./db.js";
import { type AppEnv, idParam, Problem, readBody } from "./http.js";
import { clearOldCounters, hit } from "./limits.js";
import { users } from "./schema.js";
import * as appointments from "./services/appointments.js";
import { assist, tidy } from "./services/assistant.js";
import * as billing from "./services/billing.js";
import * as clinic from "./services/clinic.js";
import { clearExpiredDemos, createDemo, demoUser } from "./services/demo.js";
import { listEvents } from "./services/log.js";
import * as patients from "./services/patients.js";
import { report } from "./services/reports.js";
import * as visits from "./services/visits.js";

export const app = new Hono<AppEnv>().basePath("/api");

app.use(secureHeaders());
app.use(async (c, next) => {
  c.header("cache-control", "no-store");
  // Other sites cannot send this header without permission we never give.
  if (c.req.method !== "GET" && c.req.header("x-rifq") !== "1") throw new Problem(403, "bad_origin");
  c.set("db", await getDb());
  await next();
});

app.onError((error, c) => {
  if (error instanceof Problem) return c.json({ code: error.code, data: error.data }, error.status);
  console.error(error);
  return c.json({ code: "server" }, 500);
});
app.notFound((c) => c.json({ code: "not_found" }, 404));

app.get("/health", async (c) => {
  await c.get("db").select({ id: users.id }).from(users).limit(1);
  return c.json({ ok: true });
});

/* Signing in */

app.post("/auth/login", async (c) => {
  const db = c.get("db");
  const { email, password } = await readBody(c, loginInput);
  const within = (await hit(db, `login:${callerKey(c)}`, 900, 20)) && (await hit(db, `login:${email}`, 900, 10));
  if (!within) throw new Problem(429, "too_many_tries");
  const [user] = await db.select().from(users).where(eq(users.email, email)).limit(1);
  // The same work and the same answer whether or not the email exists.
  const stored = user?.passwordHash ?? "AAAAAAAAAAAAAAAAAAAAAA.AAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAA";
  if (!(await verifyPassword(password, stored)) || !user?.isActive) throw new Problem(401, "wrong_login");
  await startSession(c, db, user.id);
  return c.json({ ok: true });
});

app.post("/auth/logout", async (c) => {
  await endSession(c, c.get("db"));
  return c.json({ ok: true });
});

app.post("/demo", async (c) => {
  const db = c.get("db");
  const { role } = await readBody(c, demoInput);
  if (!(await hit(db, `demo:${callerKey(c)}`, 3600, 12))) throw new Problem(429, "too_many_demos");
  if (!(await hit(db, "demo:all", 86_400, 500))) throw new Problem(429, "too_many_demos");
  await clearExpiredDemos(db);
  await clearOldCounters(db);
  const demo = await createDemo(db);
  await startSession(c, db, role === "doctor" ? demo.doctorId : demo.receptionId);
  return c.json({ ok: true });
});

app.get("/me", async (c) => {
  const actor = await findActor(c, c.get("db"));
  if (!actor) return c.json(null);
  const { id, role, nameAr, nameEn, email } = actor.user;
  return c.json({ user: { id, role, nameAr, nameEn, email }, clinic: clinic.clinicDto(actor.clinic), assistant: aiReady() });
});

/* Everything below needs a signed-in person, and stays inside their clinic. */

app.use(signedIn);

app.post("/demo/switch", async (c) => {
  const { db, clinic: own } = c.get("actor");
  if (!own.isDemo) throw new Problem(403, "demo_only");
  const { role } = await readBody(c, demoInput);
  const userId = await demoUser(db, own.id, role);
  if (!userId) throw new Problem(404, "not_found");
  await switchSession(c, db, userId);
  return c.json({ ok: true });
});

app.get("/today", async (c) => c.json(await appointments.today(c.get("actor"))));

const dayQuery = (value: string | undefined, fallback: string) => {
  if (!value) return fallback;
  if (!isDay(value)) throw new Problem(422, "invalid", { day: "date" });
  return value;
};

app.get("/appointments", async (c) => {
  const from = dayQuery(c.req.query("from"), dayOf(new Date()));
  const to = dayQuery(c.req.query("to"), from);
  if (to < from || to > addDays(from, 31)) throw new Problem(422, "invalid", { to: "range" });
  return c.json(await appointments.listBetween(c.get("actor"), at(from, 0), at(addDays(to, 1), 0)));
});
app.get("/slots", async (c) => c.json(await appointments.slotsOn(c.get("actor"), dayQuery(c.req.query("day"), dayOf(new Date())))));
app.post("/appointments", async (c) => c.json(await appointments.book(c.get("actor"), await readBody(c, bookingInput)), 201));
app.post("/walk-ins", async (c) => c.json(await appointments.walkIn(c.get("actor"), await readBody(c, walkInInput)), 201));
app.patch("/appointments/:id", async (c) => {
  await appointments.reschedule(c.get("actor"), idParam(c), await readBody(c, rescheduleInput));
  return c.json({ ok: true });
});
app.post("/appointments/:id/move", async (c) => {
  await appointments.move(c.get("actor"), idParam(c), (await readBody(c, moveInput)).to);
  return c.json({ ok: true });
});

app.get("/patients", async (c) => {
  const page = Math.min(Math.max(Math.trunc(Number(c.req.query("page"))) || 1, 1), 10_000);
  return c.json(await patients.listPatients(c.get("actor"), (c.req.query("q") ?? "").slice(0, 80), page));
});
app.post("/patients", async (c) => c.json(await patients.createPatient(c.get("actor"), await readBody(c, newPatientInput)), 201));
app.get("/patients/:id", async (c) => c.json(await patients.patientFile(c.get("actor"), idParam(c))));
app.put("/patients/:id", async (c) => {
  await patients.updatePatient(c.get("actor"), idParam(c), await readBody(c, patientInput));
  return c.json({ ok: true });
});
app.post("/patients/:id/allergies", async (c) => {
  await patients.addAllergy(c.get("actor"), idParam(c), await readBody(c, allergyInput));
  return c.json({ ok: true }, 201);
});
app.delete("/patients/:id/allergies/:allergyId", doctorOnly, async (c) => {
  await patients.removeAllergy(c.get("actor"), idParam(c), idParam(c, "allergyId"));
  return c.json({ ok: true });
});

/* Medical records: the doctor only. */

const startInput = z.object({ appointmentId: z.uuid().optional(), patientId: z.uuid().optional() })
  .refine((v) => v.appointmentId || v.patientId, "required");

app.use("/visits", doctorOnly);
app.use("/visits/*", doctorOnly);
app.use("/prescriptions/*", doctorOnly);
app.post("/visits", async (c) => c.json(await visits.startVisit(c.get("actor"), await readBody(c, startInput)), 201));
app.get("/visits/:id", async (c) => c.json(await visits.visitPage(c.get("actor"), idParam(c))));
app.patch("/visits/:id", async (c) => c.json(await visits.saveVisit(c.get("actor"), idParam(c), await readBody(c, visitInput))));
app.put("/visits/:id/draft-rx", async (c) => {
  await visits.saveDraftRx(c.get("actor"), idParam(c), await readBody(c, rxInput));
  return c.json({ ok: true });
});
app.post("/visits/:id/sign", async (c) => {
  const { version } = await readBody(c, z.object({ version: z.number().int().positive() }));
  await visits.signVisit(c.get("actor"), idParam(c), version);
  return c.json({ ok: true });
});
app.post("/visits/:id/undo", async (c) => {
  await visits.undoVisit(c.get("actor"), idParam(c));
  return c.json({ ok: true });
});
app.post("/visits/:id/addenda", async (c) => {
  await visits.addAddendum(c.get("actor"), idParam(c), (await readBody(c, addendumInput)).body);
  return c.json({ ok: true }, 201);
});
app.post("/visits/:id/prescriptions", async (c) => c.json(await visits.issueRx(c.get("actor"), idParam(c), await readBody(c, rxInput)), 201));
app.get("/prescriptions/:id", async (c) => c.json(await visits.printRx(c.get("actor"), idParam(c))));
app.post("/prescriptions/:id/void", async (c) => {
  await visits.voidRx(c.get("actor"), idParam(c), (await readBody(c, reasonInput)).reason);
  return c.json({ ok: true });
});

/* Money */

app.get("/invoices", async (c) =>
  c.json(
    await billing.invoicesFor(c.get("actor"), {
      unpaid: c.req.query("unpaid") === "1",
      from: c.req.query("from") ? dayQuery(c.req.query("from"), "") : undefined,
      to: c.req.query("to") ? dayQuery(c.req.query("to"), "") : undefined
    })
  )
);
app.get("/invoices/:id", async (c) => c.json(await billing.getInvoice(c.get("actor"), idParam(c))));
app.put("/invoices/:id", async (c) => {
  await billing.editInvoice(c.get("actor"), idParam(c), await readBody(c, invoiceInput));
  return c.json({ ok: true });
});
app.post("/invoices/:id/payments", async (c) => {
  await billing.pay(c.get("actor"), idParam(c), await readBody(c, paymentInput));
  return c.json({ ok: true }, 201);
});
app.post("/payments/:id/void", async (c) => {
  await billing.voidPayment(c.get("actor"), idParam(c), (await readBody(c, reasonInput)).reason);
  return c.json({ ok: true });
});

/* The clinic itself */

app.get("/reports", doctorOnly, async (c) => c.json(await report(c.get("actor"), c.req.query("days") === "7" ? 7 : 30)));
app.put("/clinic", doctorOnly, async (c) => {
  await clinic.updateClinic(c.get("actor"), await readBody(c, clinicInput));
  return c.json({ ok: true });
});
app.get("/staff", doctorOnly, async (c) => c.json(await clinic.listStaff(c.get("actor"))));
app.post("/staff", doctorOnly, async (c) => {
  await clinic.addStaff(c.get("actor"), await readBody(c, staffInput));
  return c.json({ ok: true }, 201);
});
app.post("/staff/:id/active", doctorOnly, async (c) => {
  const { active } = await readBody(c, z.object({ active: z.boolean() }));
  await clinic.setStaffActive(c.get("actor"), idParam(c), active);
  return c.json({ ok: true });
});
app.get("/events", doctorOnly, async (c) => c.json(await listEvents(c.get("actor"))));

app.post("/assistant", async (c) => c.json(await assist(c.get("actor"), await readBody(c, assistantInput))));
app.post("/assistant/tidy", doctorOnly, async (c) => {
  const { text, lang } = await readBody(c, tidyInput);
  return c.json(await tidy(c.get("actor"), text, lang));
});

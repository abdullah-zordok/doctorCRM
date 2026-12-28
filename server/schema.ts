import { sql } from "drizzle-orm";
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  primaryKey,
  smallint,
  text,
  timestamp,
  uniqueIndex,
  uuid
} from "drizzle-orm/pg-core";
import type { PayMethod, Role, Status, VisitType } from "../shared/flow.js";
import type { VatPayer } from "../shared/money.js";
import type { Shift } from "../shared/time.js";
import type { InvoiceLine, RxItem } from "../shared/types.js";

const id = () => uuid("id").primaryKey().defaultRandom();
const at = (name: string) => timestamp(name, { withTimezone: true, mode: "date" });
const createdAt = () => at("created_at").notNull().defaultNow();

/** One clinic is one workspace. Every other row belongs to a clinic. */
export const clinics = pgTable(
  "clinics",
  {
    id: id(),
    nameAr: text("name_ar").notNull(),
    nameEn: text("name_en").notNull(),
    specialtyAr: text("specialty_ar").notNull().default(""),
    specialtyEn: text("specialty_en").notNull().default(""),
    phone: text("phone").notNull().default(""),
    addressAr: text("address_ar").notNull().default(""),
    addressEn: text("address_en").notNull().default(""),
    workDays: jsonb("work_days").$type<number[]>().notNull(),
    shifts: jsonb("shifts").$type<Shift[]>().notNull(),
    slotMinutes: smallint("slot_minutes").notNull().default(20),
    feeNew: integer("fee_new").notNull(),
    feeFollowUp: integer("fee_follow_up").notNull(),
    feeProcedure: integer("fee_procedure").notNull(),
    vatEnabled: boolean("vat_enabled").notNull().default(true),
    nextFileNo: integer("next_file_no").notNull().default(1001),
    nextRxNo: integer("next_rx_no").notNull().default(1),
    nextInvoiceNo: integer("next_invoice_no").notNull().default(1),
    isDemo: boolean("is_demo").notNull().default(false),
    expiresAt: at("expires_at"),
    createdAt: createdAt()
  },
  (t) => [index("clinics_expires").on(t.expiresAt)]
);

const clinicId = () =>
  uuid("clinic_id")
    .notNull()
    .references(() => clinics.id, { onDelete: "cascade" });

export const users = pgTable(
  "users",
  {
    id: id(),
    clinicId: clinicId(),
    role: text("role").$type<Role>().notNull(),
    nameAr: text("name_ar").notNull(),
    nameEn: text("name_en").notNull(),
    email: text("email").notNull().unique(),
    passwordHash: text("password_hash").notNull(),
    licenseNo: text("license_no").notNull().default(""),
    isActive: boolean("is_active").notNull().default(true),
    createdAt: createdAt()
  },
  (t) => [index("users_clinic").on(t.clinicId)]
);

/** Signing out deletes the row, so a copied cookie stops working at once. */
export const sessions = pgTable(
  "sessions",
  {
    tokenHash: text("token_hash").primaryKey(),
    userId: uuid("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    expiresAt: at("expires_at").notNull(),
    createdAt: createdAt()
  },
  (t) => [index("sessions_user").on(t.userId)]
);

export const patients = pgTable(
  "patients",
  {
    id: id(),
    clinicId: clinicId(),
    fileNo: integer("file_no").notNull(),
    nameAr: text("name_ar").notNull(),
    nameEn: text("name_en").notNull().default(""),
    phone: text("phone").notNull(),
    gender: text("gender").$type<"m" | "f">().notNull(),
    birthDate: date("birth_date", { mode: "string" }).notNull(),
    isCitizen: boolean("is_citizen").notNull().default(true),
    conditions: jsonb("conditions").$type<string[]>().notNull().default([]),
    note: text("note").notNull().default(""),
    /** Folded names + file number + local phone, for forgiving search. */
    searchText: text("search_text").notNull(),
    foldedName: text("folded_name").notNull(),
    createdAt: createdAt(),
    updatedAt: at("updated_at").notNull().defaultNow()
  },
  (t) => [
    uniqueIndex("patients_file_no").on(t.clinicId, t.fileNo),
    // A family can share a phone, but the same name on the same phone is the same person.
    uniqueIndex("patients_same_person").on(t.clinicId, t.phone, t.foldedName)
  ]
);

const patientId = () =>
  uuid("patient_id")
    .notNull()
    .references(() => patients.id, { onDelete: "cascade" });

export const allergies = pgTable(
  "allergies",
  {
    id: id(),
    clinicId: clinicId(),
    patientId: patientId(),
    substance: text("substance").notNull(),
    cls: text("cls"),
    reaction: text("reaction").notNull().default(""),
    createdAt: createdAt()
  },
  (t) => [index("allergies_patient").on(t.patientId)]
);

export const appointments = pgTable(
  "appointments",
  {
    id: id(),
    clinicId: clinicId(),
    patientId: patientId(),
    startsAt: at("starts_at").notNull(),
    type: text("type").$type<VisitType>().notNull(),
    status: text("status").$type<Status>().notNull().default("booked"),
    walkIn: boolean("walk_in").notNull().default(false),
    note: text("note").notNull().default(""),
    arrivedAt: at("arrived_at"),
    startedAt: at("started_at"),
    finishedAt: at("finished_at"),
    createdAt: createdAt(),
    updatedAt: at("updated_at").notNull().defaultNow()
  },
  (t) => [
    index("appointments_day").on(t.clinicId, t.startsAt),
    index("appointments_patient").on(t.patientId),
    // The database itself refuses two bookings in one slot.
    uniqueIndex("appointments_one_per_slot")
      .on(t.clinicId, t.startsAt)
      .where(sql`${t.walkIn} = false and ${t.status} not in ('cancelled', 'no_show')`)
  ]
);

export const visits = pgTable(
  "visits",
  {
    id: id(),
    clinicId: clinicId(),
    patientId: patientId(),
    appointmentId: uuid("appointment_id")
      .notNull()
      .references(() => appointments.id, { onDelete: "cascade" }),
    doctorId: uuid("doctor_id")
      .notNull()
      .references(() => users.id),
    complaint: text("complaint").notNull().default(""),
    findings: text("findings").notNull().default(""),
    diagnosis: text("diagnosis").notNull().default(""),
    plan: text("plan").notNull().default(""),
    bpSys: smallint("bp_sys"),
    bpDia: smallint("bp_dia"),
    pulse: smallint("pulse"),
    tempTenths: smallint("temp_tenths"),
    spo2: smallint("spo2"),
    weightTenths: smallint("weight_tenths"),
    followUpDays: smallint("follow_up_days"),
    /** Goes up with every save; an older screen cannot overwrite a newer one. */
    version: integer("version").notNull().default(1),
    startedAt: at("started_at").notNull().defaultNow(),
    signedAt: at("signed_at")
  },
  (t) => [
    uniqueIndex("visits_appointment").on(t.appointmentId),
    index("visits_patient").on(t.patientId, t.startedAt),
    index("visits_clinic").on(t.clinicId, t.startedAt)
  ]
);

const visitId = () =>
  uuid("visit_id")
    .notNull()
    .references(() => visits.id, { onDelete: "cascade" });

/** Corrections to a signed visit are added, never written over it. */
export const addenda = pgTable(
  "addenda",
  {
    id: id(),
    clinicId: clinicId(),
    visitId: visitId(),
    authorId: uuid("author_id")
      .notNull()
      .references(() => users.id),
    body: text("body").notNull(),
    createdAt: createdAt()
  },
  (t) => [index("addenda_visit").on(t.visitId)]
);

export const prescriptions = pgTable(
  "prescriptions",
  {
    id: id(),
    clinicId: clinicId(),
    visitId: visitId(),
    patientId: patientId(),
    /** Null while it is a draft inside an open visit. */
    rxNo: integer("rx_no"),
    items: jsonb("items").$type<RxItem[]>().notNull(),
    advice: text("advice").notNull().default(""),
    /** Filled when the doctor kept a medicine despite a recorded allergy. */
    overrideReason: text("override_reason").notNull().default(""),
    issuedAt: at("issued_at"),
    voidedAt: at("voided_at"),
    voidReason: text("void_reason").notNull().default(""),
    createdAt: createdAt()
  },
  (t) => [
    index("prescriptions_visit").on(t.visitId),
    index("prescriptions_patient").on(t.patientId),
    uniqueIndex("prescriptions_no").on(t.clinicId, t.rxNo)
  ]
);

export const invoices = pgTable(
  "invoices",
  {
    id: id(),
    clinicId: clinicId(),
    patientId: patientId(),
    visitId: uuid("visit_id").references(() => visits.id, { onDelete: "cascade" }),
    invoiceNo: integer("invoice_no").notNull(),
    lines: jsonb("lines").$type<InvoiceLine[]>().notNull(),
    subtotal: integer("subtotal").notNull(),
    discount: integer("discount").notNull().default(0),
    vat: integer("vat").notNull().default(0),
    vatPayer: text("vat_payer").$type<VatPayer>().notNull(),
    total: integer("total").notNull(),
    createdAt: createdAt()
  },
  (t) => [
    uniqueIndex("invoices_no").on(t.clinicId, t.invoiceNo),
    uniqueIndex("invoices_visit").on(t.visitId),
    index("invoices_patient").on(t.patientId),
    index("invoices_created").on(t.clinicId, t.createdAt)
  ]
);

/** Append-only. A wrong payment is cancelled with a reason and stays visible. */
export const payments = pgTable(
  "payments",
  {
    id: id(),
    clinicId: clinicId(),
    invoiceId: uuid("invoice_id")
      .notNull()
      .references(() => invoices.id, { onDelete: "cascade" }),
    amount: integer("amount").notNull(),
    method: text("method").$type<PayMethod>().notNull(),
    receivedBy: uuid("received_by")
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
    voidedAt: at("voided_at"),
    voidedBy: uuid("voided_by").references(() => users.id),
    voidReason: text("void_reason").notNull().default("")
  },
  (t) => [index("payments_invoice").on(t.invoiceId), index("payments_created").on(t.clinicId, t.createdAt)]
);

/** Who did what and when, for the doctor to read. */
export const events = pgTable(
  "events",
  {
    id: id(),
    clinicId: clinicId(),
    userId: uuid("user_id").references(() => users.id, { onDelete: "set null" }),
    action: text("action").notNull(),
    subject: text("subject").notNull().default(""),
    createdAt: createdAt()
  },
  (t) => [index("events_clinic").on(t.clinicId, t.createdAt)]
);

/** Counters that hold across server instances (sign-in tries, demo copies, assistant use). */
export const counters = pgTable(
  "counters",
  {
    key: text("key").notNull(),
    windowStart: at("window_start").notNull(),
    count: integer("count").notNull().default(0)
  },
  (t) => [primaryKey({ columns: [t.key, t.windowStart] })]
);

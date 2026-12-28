/** One set of input rules, used by the forms and enforced by the server. */
import { z } from "zod";
import { ALLERGY_CLASS_IDS } from "./drugs.js";
import { PAY_METHODS, STATUSES, VISIT_TYPES } from "./flow.js";
import { latinDigits, normalizePhone } from "./text.js";
import { isDay, toMinute } from "./time.js";

// The site's security policy forbids code built from strings, so zod must not try it.
z.config({ jitless: true });

const line = (max: number) => z.string().trim().max(max, "too_long");
const required = (max: number) => line(max).min(1, "required");
const block = (max = 4000) => z.string().max(max, "too_long");
const halalas = z.number().int().min(0).max(10_000_000);

export const phoneInput = z
  .string()
  .trim()
  .min(1, "required")
  .transform((value, ctx) => {
    const phone = normalizePhone(value);
    if (!phone) {
      ctx.addIssue({ code: "custom", message: "phone" });
      return z.NEVER;
    }
    return phone;
  });

const birthDate = z
  .string()
  .min(1, "required")
  .refine((v) => isDay(v) && v >= "1900-01-01" && v <= new Date().toISOString().slice(0, 10), "date");

export const patientInput = z.object({
  nameAr: required(80),
  nameEn: line(80).default(""),
  phone: phoneInput,
  gender: z.enum(["m", "f"], "required"),
  birthDate,
  isCitizen: z.boolean(),
  conditions: z.array(required(60)).max(12).default([]),
  note: line(500).default("")
});
export type PatientInput = z.infer<typeof patientInput>;

export const allergyInput = z.object({
  substance: required(60),
  cls: z.enum(ALLERGY_CLASS_IDS as [string, ...string[]]).nullable().default(null),
  reaction: line(120).default("")
});

export const newPatientInput = patientInput.extend({ allergies: z.array(allergyInput).max(10).default([]) });

export const bookingInput = z.object({
  patientId: z.uuid(),
  startsAt: z.iso.datetime({ offset: true }),
  type: z.enum(VISIT_TYPES),
  note: line(300).default("")
});

export const walkInInput = z.object({
  patientId: z.uuid(),
  type: z.enum(VISIT_TYPES),
  note: line(300).default("")
});

export const rescheduleInput = z.object({
  startsAt: z.iso.datetime({ offset: true }).optional(),
  type: z.enum(VISIT_TYPES).optional(),
  note: line(300).optional()
});

export const moveInput = z.object({ to: z.enum(STATUSES) });

const vital = (min: number, max: number) => z.number().min(min, "range").max(max, "range").nullable();

export const visitInput = z.object({
  version: z.number().int().positive(),
  complaint: block(),
  findings: block(),
  diagnosis: block(1000),
  plan: block(),
  bpSys: vital(40, 300),
  bpDia: vital(20, 200),
  pulse: vital(20, 250),
  temp: vital(30, 45),
  spo2: vital(50, 100),
  weight: vital(1, 400),
  followUpDays: z.number().int().min(1).max(365).nullable()
});
export type VisitInput = z.infer<typeof visitInput>;

export const rxItem = z.object({
  drug: required(120),
  form: line(80).default(""),
  dose: line(80).default(""),
  times: line(80).default(""),
  days: line(40).default(""),
  note: line(160).default("")
});

export const rxInput = z.object({
  items: z.array(rxItem).max(15),
  advice: line(600).default(""),
  overrideReason: line(300).default("")
});

export const reasonInput = z.object({ reason: required(300) });
export const addendumInput = z.object({ body: required(2000) });

export const invoiceInput = z.object({
  lines: z.array(z.object({ label: required(100), labelEn: line(100).default(""), amount: halalas })).min(1).max(20),
  discount: halalas.default(0)
});

export const paymentInput = z.object({
  amount: z.number().int().min(1, "required").max(10_000_000),
  method: z.enum(PAY_METHODS),
  /** Sent by the form so a double press cannot take the money twice. */
  requestId: z.uuid()
});

const hhmm = z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$|^24:00$/, "time");

export const clinicInput = z
  .object({
    nameAr: required(80),
    nameEn: required(80),
    specialtyAr: line(80),
    specialtyEn: line(80),
    phone: line(30),
    addressAr: line(160),
    addressEn: line(160),
    workDays: z.array(z.number().int().min(0).max(6)).min(1, "required").max(7),
    shifts: z.array(z.tuple([hhmm, hhmm])).min(1).max(3),
    slotMinutes: z.union([z.literal(10), z.literal(15), z.literal(20), z.literal(30), z.literal(45), z.literal(60)]),
    feeNew: halalas,
    feeFollowUp: halalas,
    feeProcedure: halalas,
    vatEnabled: z.boolean()
  })
  .superRefine((value, ctx) => {
    let lastEnd = -1;
    value.shifts.forEach(([start, end], i) => {
      if (toMinute(start) >= toMinute(end) || toMinute(start) < lastEnd) {
        ctx.addIssue({ code: "custom", path: ["shifts", i], message: "shift_order" });
      }
      lastEnd = toMinute(end);
    });
  });
export type ClinicInput = z.infer<typeof clinicInput>;

export const staffInput = z.object({
  nameAr: required(80),
  nameEn: line(80).default(""),
  email: z.email("email").transform((v) => v.toLowerCase()),
  password: z.string().min(10, "password").max(100)
});

export const loginInput = z.object({
  email: z.string().trim().toLowerCase().min(1, "required").max(200),
  password: z.string().min(1, "required").max(200)
});

export const demoInput = z.object({ role: z.enum(["doctor", "reception"]) });

export const assistantInput = z.object({
  message: required(600).transform(latinDigits),
  patientId: z.uuid().nullable().default(null),
  lang: z.enum(["ar", "en"]).default("ar"),
  history: z
    .array(z.object({ role: z.enum(["user", "assistant"]), text: z.string().max(1500) }))
    .max(6)
    .default([])
});

export const tidyInput = z.object({ text: required(3000), lang: z.enum(["ar", "en"]).default("ar") });

/** First problem per field: { "phone": "phone", "shifts.0": "shift_order" }. */
export function fieldErrors(error: z.ZodError): Record<string, string> {
  const out: Record<string, string> = {};
  for (const issue of error.issues) {
    const key = issue.path.join(".");
    out[key] ??= /^[a-z_]+$/.test(issue.message) ? issue.message : "invalid";
  }
  return out;
}

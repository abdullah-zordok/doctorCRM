/** What the API sends and the screens read. */
import type { PayMethod, Role, Status, VisitType } from "./flow.js";
import type { VatPayer } from "./money.js";
import type { Shift } from "./time.js";

export type RxItem = { drug: string; form: string; dose: string; times: string; days: string; note: string };
export type InvoiceLine = { label: string; labelEn: string; amount: number };

export type Me = {
  user: { id: string; role: Role; nameAr: string; nameEn: string; email: string };
  clinic: Clinic;
  assistant: boolean;
};

export type Clinic = {
  id: string;
  nameAr: string;
  nameEn: string;
  specialtyAr: string;
  specialtyEn: string;
  phone: string;
  addressAr: string;
  addressEn: string;
  workDays: number[];
  shifts: Shift[];
  slotMinutes: number;
  feeNew: number;
  feeFollowUp: number;
  feeProcedure: number;
  vatEnabled: boolean;
  isDemo: boolean;
  expiresAt: string | null;
};

export type Allergy = { id: string; substance: string; cls: string | null; reaction: string };

export type PatientBrief = {
  id: string;
  fileNo: number;
  nameAr: string;
  nameEn: string;
  phone: string;
  gender: "m" | "f";
  birthDate: string;
  isCitizen: boolean;
  allergies: Allergy[];
};

export type PatientRow = PatientBrief & { lastVisit: string | null; nextAppointment: string | null; due: number };

export type Appointment = {
  id: string;
  startsAt: string;
  type: VisitType;
  status: Status;
  walkIn: boolean;
  note: string;
  arrivedAt: string | null;
  startedAt: string | null;
  finishedAt: string | null;
  visitId: string | null;
  /** When the doctor wants to see the patient again. Known once the visit is signed. */
  followUpDays: number | null;
  invoiceId: string | null;
  /** Left to pay on this visit's invoice, in halalas. */
  due: number;
  patient: PatientBrief;
};

export type Today = {
  day: string;
  now: string;
  appointments: Appointment[];
  /** Taken at the desk today, by method. */
  collected: { method: PayMethod; amount: number }[];
};

export type Slot = { startsAt: string; taken: boolean; past: boolean };

export type Vitals = {
  bpSys: number | null;
  bpDia: number | null;
  pulse: number | null;
  temp: number | null;
  spo2: number | null;
  weight: number | null;
};

export type Prescription = {
  id: string;
  rxNo: number | null;
  items: RxItem[];
  advice: string;
  overrideReason: string;
  issuedAt: string | null;
  voidedAt: string | null;
  voidReason: string;
};

export type Visit = Vitals & {
  id: string;
  appointmentId: string;
  type: VisitType;
  complaint: string;
  findings: string;
  diagnosis: string;
  plan: string;
  followUpDays: number | null;
  version: number;
  startedAt: string;
  signedAt: string | null;
  doctor: { nameAr: string; nameEn: string; licenseNo: string };
  prescriptions: Prescription[];
  addenda: { id: string; body: string; createdAt: string; authorAr: string; authorEn: string }[];
};

export type VisitPage = { visit: Visit; patient: PatientBrief & { conditions: string[]; note: string }; history: Visit[] };

export type Payment = {
  id: string;
  amount: number;
  method: PayMethod;
  createdAt: string;
  byAr: string;
  byEn: string;
  voidedAt: string | null;
  voidReason: string;
};

export type Invoice = {
  id: string;
  invoiceNo: number;
  createdAt: string;
  lines: InvoiceLine[];
  subtotal: number;
  discount: number;
  vat: number;
  vatPayer: VatPayer;
  total: number;
  paid: number;
  due: number;
  visitId: string | null;
  patient: PatientBrief;
  payments: Payment[];
};

export type PatientFile = {
  patient: PatientBrief & { conditions: string[]; note: string; createdAt: string };
  appointments: Omit<Appointment, "patient">[];
  /** Empty for the receptionist. */
  visits: Visit[];
  invoices: Omit<Invoice, "patient">[];
  family: { id: string; nameAr: string; nameEn: string; fileNo: number }[];
};

export type Report = {
  from: string;
  to: string;
  days: { day: string; visits: number; collected: number }[];
  collected: number;
  due: number;
  visits: number;
  newPatients: number;
  noShow: number;
  attended: number;
  /** Median minutes from arrival to entering the room. */
  waitMinutes: number | null;
  methods: { method: PayMethod; amount: number }[];
};

export type StaffMember = { id: string; role: Role; nameAr: string; nameEn: string; email: string; isActive: boolean };
export type EventRow = { id: string; action: string; subject: string; createdAt: string; byAr: string; byEn: string };

/** A booking the assistant suggests. Nothing is saved until a person presses the button. */
export type BookingOffer = { kind: "booking"; patientId: string; nameAr: string; nameEn: string; startsAt: string; type: VisitType };
export type AssistantReply = {
  text: string;
  offer: BookingOffer | null;
  patients: { id: string; nameAr: string; nameEn: string; fileNo: number }[];
  /** Set by the fixed allergy rule, never by the model. */
  allergy: { drugAr: string; drugEn: string; substance: string; nameAr: string; nameEn: string } | null;
};

export type ApiError = { code: string; field?: string; data?: unknown };

/** All amounts are whole halalas (1 riyal = 100 halalas), never fractions. */
import { latinDigits } from "./text.js";

export const VAT_PERCENT = 15;

/** Reads «150», «150.5» or «١٥٠٫٥٠». Returns null when it is not an amount. */
export function parseRiyals(value: string | number): number | null {
  const text = latinDigits(String(value)).replace(/٫/g, ".").replace(/[٬,\s]/g, "");
  if (!/^\d{1,7}(\.\d{1,2})?$/.test(text)) return null;
  const [whole = "0", part = ""] = text.split(".");
  return Number(whole) * 100 + Number(part.padEnd(2, "0"));
}

export function formatRiyals(halalas: number): string {
  const whole = halalas % 100 === 0;
  return new Intl.NumberFormat("en-US", {
    minimumFractionDigits: whole ? 0 : 2,
    maximumFractionDigits: 2
  }).format(halalas / 100);
}

export type VatPayer = "none" | "patient" | "state";

export type InvoiceTotals = {
  subtotal: number;
  discount: number;
  net: number;
  vat: number;
  vatPayer: VatPayer;
  /** What the patient pays. */
  total: number;
};

/**
 * Saudi private clinics charge 15% VAT. The state bears it for Saudi citizens,
 * so it is shown on the paper but not collected from them.
 */
export function invoiceTotals(input: {
  lines: { amount: number }[];
  discount: number;
  vatEnabled: boolean;
  isCitizen: boolean;
}): InvoiceTotals {
  const subtotal = input.lines.reduce((sum, line) => sum + line.amount, 0);
  const discount = Math.min(Math.max(input.discount, 0), subtotal);
  const net = subtotal - discount;
  const vat = input.vatEnabled ? Math.round((net * VAT_PERCENT) / 100) : 0;
  const vatPayer: VatPayer = !input.vatEnabled ? "none" : input.isCitizen ? "state" : "patient";
  return { subtotal, discount, net, vat, vatPayer, total: vatPayer === "patient" ? net + vat : net };
}

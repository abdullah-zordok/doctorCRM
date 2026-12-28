import { describe, expect, it } from "vitest";
import { checkPrescription, findDrug, searchDrugs } from "../shared/drugs.js";
import { invoiceTotals, parseRiyals } from "../shared/money.js";
import { foldName, isValidSaudiId, normalizePhone } from "../shared/text.js";
import { ageOn, at, dayOf, minuteOf, slotMinutes } from "../shared/time.js";

describe("names and phones", () => {
  it("finds the same name however it is typed", () => {
    expect(foldName("إبراهيم")).toBe(foldName("ابراهيم"));
    expect(foldName("سارة")).toBe(foldName("ساره"));
    expect(foldName("عبد الله")).toBe(foldName("عبدالله"));
    expect(foldName("مُنى")).toBe(foldName("مني"));
  });
  it("accepts every way of writing a Saudi mobile and refuses the rest", () => {
    for (const v of ["0551234567", "551234567", "+966551234567", "00966 55 123 4567", "٠٥٥١٢٣٤٥٦٧"]) {
      expect(normalizePhone(v)).toBe("+966551234567");
    }
    for (const v of ["abc", "", "055123", "+96655123", "0112345678"]) expect(normalizePhone(v)).toBeNull();
    expect(normalizePhone("+201001234567")).toBe("+201001234567");
  });
  it("checks the ID's last digit", () => {
    expect(isValidSaudiId("1000000008")).toBe(true);
    expect(isValidSaudiId("1000000009")).toBe(false);
    expect(isValidSaudiId("3000000000")).toBe(false);
  });
});

describe("money", () => {
  it("reads riyals exactly", () => {
    expect(parseRiyals("150.5")).toBe(15050);
    expect(parseRiyals("١٥٠٫٢٥")).toBe(15025);
    expect(parseRiyals("0.29")).toBe(29);
    for (const v of ["-5", "1.234", "abc", ""]) expect(parseRiyals(v)).toBeNull();
  });
  it("shows VAT to a citizen but collects it only from a non-citizen", () => {
    const base = { lines: [{ amount: 20_000 }], discount: 0, vatEnabled: true };
    expect(invoiceTotals({ ...base, isCitizen: true })).toMatchObject({ vat: 3000, vatPayer: "state", total: 20_000 });
    expect(invoiceTotals({ ...base, isCitizen: false })).toMatchObject({ vat: 3000, vatPayer: "patient", total: 23_000 });
    expect(invoiceTotals({ ...base, vatEnabled: false, isCitizen: false })).toMatchObject({ vat: 0, vatPayer: "none", total: 20_000 });
  });
});

describe("clinic time", () => {
  it("uses Riyadh's day, not UTC's", () => {
    expect(dayOf("2026-12-29T21:30:00Z")).toBe("2026-12-30");
    expect(minuteOf("2026-12-29T21:30:00Z")).toBe(30);
    expect(at("2026-12-30", 30).toISOString()).toBe("2026-12-29T21:30:00.000Z");
  });
  it("offers only whole slots inside the shifts", () => {
    const hours = { days: [0, 1, 2, 3, 4], shifts: [["09:00", "10:00"], ["17:00", "17:50"]] as [string, string][], slotMinutes: 20 };
    expect(slotMinutes("2026-12-29", hours)).toEqual([540, 560, 580, 1020, 1040]);
    expect(slotMinutes("2027-01-01", hours)).toEqual([]);
  });
  it("counts age on the birthday", () => {
    expect(ageOn("2000-12-30", "2026-12-29")).toBe(25);
    expect(ageOn("2000-12-30", "2026-12-30")).toBe(26);
  });
});

describe("allergy check", () => {
  const penicillin = [{ id: "a", substance: "البنسلين", cls: "penicillin" }];
  it("stops the whole group, by any of its names", () => {
    for (const drug of ["Amoxicillin", "أموكسيسيلين", "اموكسيسيلين 500", "Augmentin 1g", "اوجمنتين"]) {
      expect(checkPrescription([{ drug }], penicillin)).toMatchObject([{ level: "stop", item: 0 }]);
    }
  });
  it("warns about the related group and stays quiet about safe ones", () => {
    expect(checkPrescription([{ drug: "Cefuroxime" }], penicillin)).toMatchObject([{ level: "caution", rule: "related" }]);
    expect(checkPrescription([{ drug: "Azithromycin" }], penicillin)).toEqual([]);
  });
  it("matches an allergy written as a medicine's name", () => {
    expect(checkPrescription([{ drug: "Brufen" }], [{ id: "b", substance: "ايبوبروفين", cls: null }])).toMatchObject([{ level: "stop" }]);
    expect(checkPrescription([{ drug: "دواء س" }], [{ id: "b", substance: "دواء س", cls: null }])[0]).toMatchObject({ level: "stop" });
  });
  it("notices the same medicine twice and says when it does not know one", () => {
    expect(checkPrescription([{ drug: "Panadol" }, { drug: "بنادول اكسترا" }], [])).toMatchObject([{ rule: "repeat", item: 1, other: 0 }]);
    expect(checkPrescription([{ drug: "شيء غير معروف" }], penicillin)).toMatchObject([{ level: "note", rule: "unknown" }]);
    expect(checkPrescription([{ drug: "شيء غير معروف" }], [])).toEqual([]);
  });
  it("prefers the longest name and searches in both languages", () => {
    expect(findDrug("panadol extra 24")?.en).toBe("Paracetamol + Caffeine");
    expect(searchDrugs("بنا")[0]?.en).toBe("Paracetamol");
    expect(searchDrugs("amox").map((d) => d.en)).toEqual(["Amoxicillin", "Amoxicillin + Clavulanate"]);
  });
});

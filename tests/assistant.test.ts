import { beforeAll, describe, expect, it } from "vitest";
import { type ChatMessage, useAsk } from "../server/ai.js";
import { demo, freshDb } from "./client.js";

let sent: ChatMessage[] = [];
let answer: string | ((messages: ChatMessage[]) => string) = "";
beforeAll(async () => {
  await freshDb();
  useAsk(async (messages) => {
    sent = messages;
    return typeof answer === "string" ? answer : answer(messages);
  });
});
const facts = () => sent.at(-1)?.content ?? "";

describe("assistant", () => {
  it("hands the doctor the named patient's file and adds the fixed allergy warning itself", async () => {
    const b = await demo("doctor");
    answer = '```json\n{"answer":"عندها ربو خفيف.","booking":null}\n```';
    const r = await b.post("/assistant", { message: "لخص ملف نورة العتيبي، أبي أعطيها أموكسيسيلين" });
    expect(r.body).toMatchObject({ text: "عندها ربو خفيف.", offer: null, allergy: { drugEn: "Amoxicillin", substance: "البنسلين" } });
    expect(r.body.patients[0].nameEn).toMatch(/^Noura/);
    expect(facts()).toContain("التهاب الجيوب الأنفية");
    expect(facts()).toContain("البنسلين");
  });

  it("tells how long each person has waited, with names in the language of the question", async () => {
    const b = await demo("reception");
    answer = '{"answer":"ok","booking":null}';
    await b.post("/assistant", { message: "Who is waiting?", lang: "en" });
    expect(facts()).toMatch(/Noura Saad Alotaibi \(.*ينتظر منذ \d+ دقيقة/);
  });

  it("never hands the receptionist medical notes", async () => {
    const b = await demo("reception");
    answer = '{"answer":"خاص بالطبيب","booking":null}';
    await b.post("/assistant", { message: "وش تشخيص نورة العتيبي؟" });
    expect(facts()).toContain("نورة سعد العتيبي");
    expect(JSON.stringify(sent.slice(1))).not.toMatch(/التهاب الجيوب|التشخيص:|أمراض مزمنة/);
    expect((await b.post("/assistant/tidy", { text: "ألم" })).status).toBe(403);
  });

  it("offers a booking only for a real patient and a real free time, and saves nothing", async () => {
    const b = await demo("reception");
    answer = '{"answer":"جاهز للتأكيد","booking":{"patient":"P1","slot":"S5","type":"follow_up"}}';
    const r = await b.post("/assistant", { message: "احجز لريم القحطاني مراجعة بكرة" });
    expect(r.body.offer).toMatchObject({ kind: "booking", type: "follow_up", nameEn: "Reem Khalid Alqahtani" });
    expect(facts()).toMatch(/S\d+: غدًا، .* \((فجر|صباح|ظهر|عصر|مساء)\)/);
    const before = (await b.get(`/patients/${r.body.offer.patientId}`)).body.appointments.length;
    answer = '{"answer":"تم","booking":{"patient":"P9","slot":"S9999"}}';
    expect((await b.post("/assistant", { message: "احجز لريم القحطاني" })).body.offer).toBeNull();
    expect((await b.get(`/patients/${r.body.offer.patientId}`)).body.appointments.length).toBe(before);
    expect((await b.post("/appointments", { patientId: r.body.offer.patientId, startsAt: r.body.offer.startsAt, type: "follow_up" })).status).toBe(201);
  });

  it("sorts quick notes into the visit's boxes and fails clearly on nonsense", async () => {
    const b = await demo("doctor");
    answer = '{"complaint":"كحة","findings":"","diagnosis":"نزلة برد","plan":"راحة","extra":"x"}';
    expect((await b.post("/assistant/tidy", { text: "كحة، نزلة برد، راحة" })).body).toEqual({ complaint: "كحة", findings: "", diagnosis: "نزلة برد", plan: "راحة" });
    answer = "لا أعرف";
    expect((await b.post("/assistant/tidy", { text: "كحة" })).body.code).toBe("ai_busy");
  });

  it("stops at the clinic's daily limit", async () => {
    const b = await demo("doctor");
    answer = '{"answer":"تمام","booking":null}';
    let last = { status: 0, body: { code: "" } };
    for (let i = 0; i < 31; i++) last = await b.post("/assistant", { message: "مين التالي؟" });
    expect(last).toMatchObject({ status: 429, body: { code: "ai_clinic_limit" } });
  });
});

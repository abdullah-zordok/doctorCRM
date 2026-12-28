/**
 * A short list of medicines common in outpatient clinics, and the fixed rules
 * that compare a prescription with the patient's recorded allergies.
 *
 * This is a safety net, not a drug database: it knows only what is listed
 * here, and says so for anything it does not recognise. It never suggests a dose.
 */
import { foldArabic } from "./text.js";

export const ALLERGY_CLASSES = {
  penicillin: { ar: "البنسلين", en: "Penicillin" },
  cephalosporin: { ar: "السيفالوسبورين", en: "Cephalosporins" },
  macrolide: { ar: "الماكروليد (أزيثرومايسين)", en: "Macrolides" },
  quinolone: { ar: "الكينولون (سيبروفلوكساسين)", en: "Quinolones" },
  sulfa: { ar: "السلفا", en: "Sulfa antibiotics" },
  tetracycline: { ar: "التتراسيكلين", en: "Tetracyclines" },
  nsaid: { ar: "الأسبرين ومضادات الالتهاب", en: "Aspirin and NSAIDs" },
  paracetamol: { ar: "الباراسيتامول", en: "Paracetamol" },
  opioid: { ar: "الترامادول والكودايين", en: "Tramadol and codeine" },
  ace_inhibitor: { ar: "أدوية الضغط ACE", en: "ACE inhibitors" }
} as const;
export type AllergyClass = keyof typeof ALLERGY_CLASSES;
export const ALLERGY_CLASS_IDS = Object.keys(ALLERGY_CLASSES) as AllergyClass[];

/** Classes that sometimes react together: a caution, not a stop. */
const RELATED: Partial<Record<AllergyClass, AllergyClass[]>> = {
  penicillin: ["cephalosporin"],
  cephalosporin: ["penicillin"]
};

export type Drug = {
  id: string;
  en: string;
  ar: string;
  also: string[];
  cls?: AllergyClass;
  /** Active ingredients, used to notice the same medicine written twice. */
  has: string[];
  forms: string[];
};

const drug = (
  en: string,
  ar: string,
  forms: string[],
  also: string[] = [],
  cls?: AllergyClass,
  has: string[] = [en.toLowerCase()]
): Drug => ({ id: en.toLowerCase().replace(/[^a-z0-9]+/g, "-"), en, ar, also, cls, has, forms });

export const DRUGS: Drug[] = [
  drug("Amoxicillin", "أموكسيسيلين", ["500 mg كبسول", "250 mg/5 ml شراب"], ["amoxil", "اموكسيل"], "penicillin"),
  drug("Amoxicillin + Clavulanate", "أموكسيسيلين وكلافولانيك", ["1 g أقراص", "625 mg أقراص", "457 mg/5 ml شراب"], ["augmentin", "اوجمنتين", "co-amoxiclav"], "penicillin", ["amoxicillin", "clavulanate"]),
  drug("Flucloxacillin", "فلوكلوكساسيلين", ["500 mg كبسول"], [], "penicillin"),
  drug("Penicillin V", "بنسلين في", ["500 mg أقراص"], ["phenoxymethylpenicillin"], "penicillin"),
  drug("Ampicillin", "أمبيسيلين", ["500 mg كبسول"], [], "penicillin"),
  drug("Cefuroxime", "سيفوروكسيم", ["500 mg أقراص", "250 mg أقراص"], ["zinnat", "زينات"], "cephalosporin"),
  drug("Cefixime", "سيفيكسيم", ["400 mg كبسول", "100 mg/5 ml شراب"], ["suprax", "سوبراكس"], "cephalosporin"),
  drug("Cephalexin", "سيفالكسين", ["500 mg كبسول"], ["keflex"], "cephalosporin"),
  drug("Ceftriaxone", "سيفترياكسون", ["1 g حقن"], ["rocephin", "روسيفين"], "cephalosporin"),
  drug("Azithromycin", "أزيثرومايسين", ["500 mg أقراص", "250 mg كبسول"], ["zithromax", "زيثروماكس"], "macrolide"),
  drug("Clarithromycin", "كلاريثرومايسين", ["500 mg أقراص"], ["klacid", "كلاسيد"], "macrolide"),
  drug("Ciprofloxacin", "سيبروفلوكساسين", ["500 mg أقراص"], ["ciprobay", "سيبروباي"], "quinolone"),
  drug("Levofloxacin", "ليفوفلوكساسين", ["500 mg أقراص"], ["tavanic", "تافانيك"], "quinolone"),
  drug("Sulfamethoxazole + Trimethoprim", "سلفاميثوكسازول وتريميثوبريم", ["800/160 mg أقراص"], ["bactrim", "باكتريم", "septrin", "سبترين"], "sulfa", ["sulfamethoxazole", "trimethoprim"]),
  drug("Doxycycline", "دوكسيسيكلين", ["100 mg كبسول"], ["vibramycin"], "tetracycline"),
  drug("Metronidazole", "ميترونيدازول", ["500 mg أقراص", "250 mg أقراص"], ["flagyl", "فلاجيل"]),
  drug("Paracetamol", "باراسيتامول", ["500 mg أقراص", "1 g أقراص", "240 mg/5 ml شراب"], ["panadol", "بنادول", "adol", "ادول", "fevadol", "فيفادول", "acetaminophen"], "paracetamol"),
  drug("Paracetamol + Caffeine", "باراسيتامول وكافيين", ["500/65 mg أقراص"], ["panadol extra", "بنادول اكسترا"], "paracetamol", ["paracetamol", "caffeine"]),
  drug("Ibuprofen", "إيبوبروفين", ["400 mg أقراص", "600 mg أقراص", "100 mg/5 ml شراب"], ["brufen", "بروفين", "advil"], "nsaid"),
  drug("Diclofenac", "ديكلوفيناك", ["50 mg أقراص", "75 mg أقراص", "جل موضعي"], ["voltaren", "فولتارين", "cataflam", "كتافلام"], "nsaid"),
  drug("Naproxen", "نابروكسين", ["500 mg أقراص"], ["naprosyn"], "nsaid"),
  drug("Meloxicam", "ميلوكسيكام", ["15 mg أقراص", "7.5 mg أقراص"], ["mobic", "موبيك"], "nsaid"),
  drug("Aspirin", "أسبرين", ["81 mg أقراص", "100 mg أقراص"], ["acetylsalicylic acid", "اسبرين بروتكت"], "nsaid"),
  drug("Tramadol", "ترامادول", ["50 mg كبسول"], ["tramal", "ترامال"], "opioid"),
  drug("Omeprazole", "أوميبرازول", ["20 mg كبسول", "40 mg كبسول"], ["losec", "لوسك"]),
  drug("Esomeprazole", "إيسوميبرازول", ["20 mg أقراص", "40 mg أقراص"], ["nexium", "نيكسيوم"]),
  drug("Domperidone", "دومبيريدون", ["10 mg أقراص"], ["motilium", "موتيليوم"]),
  drug("Hyoscine butylbromide", "هيوسين", ["10 mg أقراص"], ["buscopan", "بسكوبان"]),
  drug("Metformin", "ميتفورمين", ["500 mg أقراص", "850 mg أقراص", "1000 mg أقراص"], ["glucophage", "جلوكوفاج"]),
  drug("Gliclazide", "جليكلازيد", ["60 mg أقراص", "30 mg أقراص"], ["diamicron", "دياميكرون"]),
  drug("Sitagliptin", "سيتاجليبتين", ["100 mg أقراص"], ["januvia", "جانوفيا"]),
  drug("Amlodipine", "أملوديبين", ["5 mg أقراص", "10 mg أقراص"], ["norvasc", "نورفاسك"]),
  drug("Perindopril", "بيريندوبريل", ["5 mg أقراص", "10 mg أقراص"], ["coversyl", "كوفرسيل"], "ace_inhibitor"),
  drug("Lisinopril", "ليزينوبريل", ["10 mg أقراص", "20 mg أقراص"], ["zestril", "زيستريل"], "ace_inhibitor"),
  drug("Valsartan", "فالسارتان", ["80 mg أقراص", "160 mg أقراص"], ["diovan", "ديوفان"]),
  drug("Bisoprolol", "بيسوبرولول", ["5 mg أقراص", "2.5 mg أقراص"], ["concor", "كونكور"]),
  drug("Atorvastatin", "أتورفاستاتين", ["20 mg أقراص", "40 mg أقراص"], ["lipitor", "ليبيتور"]),
  drug("Rosuvastatin", "روزوفاستاتين", ["10 mg أقراص", "20 mg أقراص"], ["crestor", "كريستور"]),
  drug("Levothyroxine", "ليفوثيروكسين", ["50 mcg أقراص", "100 mcg أقراص"], ["euthyrox", "يوثيروكس"]),
  drug("Cetirizine", "سيتريزين", ["10 mg أقراص", "5 mg/5 ml شراب"], ["zyrtec", "زيرتك"]),
  drug("Loratadine", "لوراتادين", ["10 mg أقراص"], ["claritin", "كلاريتين"]),
  drug("Fexofenadine", "فيكسوفينادين", ["120 mg أقراص", "180 mg أقراص"], ["telfast", "تلفاست"]),
  drug("Salbutamol", "سالبوتامول", ["100 mcg بخاخ"], ["ventolin", "فنتولين"]),
  drug("Budesonide + Formoterol", "بوديزونيد وفورموتيرول", ["160/4.5 mcg بخاخ"], ["symbicort", "سيمبيكورت"], undefined, ["budesonide", "formoterol"]),
  drug("Mometasone", "موميتازون", ["50 mcg بخاخ أنف"], ["nasonex", "نازونكس"]),
  drug("Montelukast", "مونتيلوكاست", ["10 mg أقراص", "5 mg أقراص مضغ"], ["singulair", "سينجولير"]),
  drug("Prednisolone", "بريدنيزولون", ["5 mg أقراص", "20 mg أقراص"], []),
  drug("Sumatriptan", "سوماتريبتان", ["50 mg أقراص"], ["imigran", "ايميجران"]),
  drug("Vitamin D3", "فيتامين د3", ["50,000 IU كبسول", "1000 IU أقراص"], ["cholecalciferol"]),
  drug("Ferrous sulfate", "حديد", ["200 mg أقراص"], ["iron"]),
  drug("Oral rehydration salts", "محلول معالجة الجفاف", ["أكياس"], ["ors"])
];

const INDEX = DRUGS.map((d) => ({
  drug: d,
  names: [d.en, d.ar, ...d.also].map((n) => foldArabic(n)).sort((a, b) => b.length - a.length)
}));

/** Finds the listed medicine in what the doctor typed («Panadol 500» → Paracetamol). */
export function findDrug(typed: string): Drug | null {
  const text = ` ${foldArabic(typed)} `;
  let best: { drug: Drug; length: number } | null = null;
  for (const entry of INDEX) {
    for (const name of entry.names) {
      if (text.includes(` ${name} `) && (!best || name.length > best.length)) {
        best = { drug: entry.drug, length: name.length };
      }
    }
  }
  return best?.drug ?? null;
}

export function searchDrugs(typed: string, limit = 7): Drug[] {
  const q = foldArabic(typed);
  if (!q) return [];
  const starts: Drug[] = [];
  const contains: Drug[] = [];
  for (const entry of INDEX) {
    if (entry.names.some((n) => n.startsWith(q))) starts.push(entry.drug);
    else if (q.length > 1 && entry.names.some((n) => n.includes(q))) contains.push(entry.drug);
  }
  return [...starts, ...contains].slice(0, limit);
}

export type KnownAllergy = { id: string; substance: string; cls: string | null };

export type SafetyAlert =
  | { level: "stop"; rule: "allergy"; item: number; allergyId: string; substance: string }
  | { level: "caution"; rule: "related"; item: number; allergyId: string; substance: string }
  | { level: "caution"; rule: "repeat"; item: number; other: number }
  | { level: "note"; rule: "unknown"; item: number };

export function checkPrescription(items: { drug: string }[], allergies: KnownAllergy[]): SafetyAlert[] {
  const alerts: SafetyAlert[] = [];
  const found = items.map((item) => findDrug(item.drug));

  items.forEach((item, i) => {
    const typed = foldArabic(item.drug);
    if (!typed) return;
    const known = found[i] ?? null;

    for (const allergy of allergies) {
      const cls = allergy.cls as AllergyClass | null;
      const named = foldArabic(allergy.substance);
      const sameMedicine =
        named.length > 2 &&
        (typed.includes(named) ||
          (known !== null && findDrug(allergy.substance)?.has.some((h) => known.has.includes(h)) === true));
      if ((cls && known?.cls === cls) || sameMedicine) {
        alerts.push({ level: "stop", rule: "allergy", item: i, allergyId: allergy.id, substance: allergy.substance });
      } else if (cls && known?.cls && RELATED[cls]?.includes(known.cls)) {
        alerts.push({ level: "caution", rule: "related", item: i, allergyId: allergy.id, substance: allergy.substance });
      }
    }

    if (known) {
      const other = found.findIndex((f, j) => j < i && f !== null && f.has.some((h) => known.has.includes(h)));
      if (other >= 0) alerts.push({ level: "caution", rule: "repeat", item: i, other });
    } else if (allergies.length > 0) {
      alerts.push({ level: "note", rule: "unknown", item: i });
    }
  });

  return alerts;
}

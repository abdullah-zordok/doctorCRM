/** Made-up people and visits for the public demo. No real patient is described here. */
import type { RxItem } from "../../shared/types.js";

type Tag = "adult" | "child" | "pressure" | "sugar" | "asthma";
export type DemoPatient = {
  nameAr: string;
  nameEn: string;
  gender: "m" | "f";
  birth: string;
  /** Same number = same family phone. */
  phone: number;
  citizen?: false;
  tag: Tag;
  conditions?: string[];
  note?: string;
  allergy?: { substance: string; cls: string | null; reaction: string };
};

export const DEMO_PATIENTS: DemoPatient[] = [
  { nameAr: "نورة سعد العتيبي", nameEn: "Noura Saad Alotaibi", gender: "f", birth: "1992-03-14", phone: 1, tag: "asthma", conditions: ["ربو خفيف"], note: "تفضّل المواعيد المسائية", allergy: { substance: "البنسلين", cls: "penicillin", reaction: "طفح جلدي وضيق تنفس، 2019" } },
  { nameAr: "فيصل ناصر الدوسري", nameEn: "Faisal Nasser Aldosari", gender: "m", birth: "1978-11-02", phone: 2, tag: "pressure", conditions: ["ضغط مرتفع"] },
  { nameAr: "ليان سعد العتيبي", nameEn: "Layan Saad Alotaibi", gender: "f", birth: "2018-06-21", phone: 1, tag: "child" },
  { nameAr: "عبدالرحمن علي الزهراني", nameEn: "Abdulrahman Ali Alzahrani", gender: "m", birth: "1965-01-30", phone: 3, tag: "sugar", conditions: ["سكري نوع ثاني", "ضغط مرتفع"], allergy: { substance: "السلفا", cls: "sulfa", reaction: "طفح جلدي" } },
  { nameAr: "ريم خالد القحطاني", nameEn: "Reem Khalid Alqahtani", gender: "f", birth: "1988-08-09", phone: 4, tag: "adult" },
  { nameAr: "محمد إقبال أحمد", nameEn: "Mohammed Iqbal Ahmed", gender: "m", birth: "1984-04-17", phone: 5, citizen: false, tag: "adult" },
  { nameAr: "إبراهيم صالح الغامدي", nameEn: "Ibrahim Saleh Alghamdi", gender: "m", birth: "1959-12-05", phone: 6, tag: "pressure", conditions: ["ضغط مرتفع", "كوليسترول"], allergy: { substance: "الأسبرين", cls: "nsaid", reaction: "ألم شديد بالمعدة" } },
  { nameAr: "جود فهد الشهري", nameEn: "Joud Fahad Alshehri", gender: "f", birth: "2021-02-11", phone: 7, tag: "child", note: "تحضر مع والدتها" },
  { nameAr: "هند عبدالله الحربي", nameEn: "Hind Abdullah Alharbi", gender: "f", birth: "1996-09-27", phone: 8, tag: "adult" },
  { nameAr: "ماريا سانتوس", nameEn: "Maria Santos", gender: "f", birth: "1990-07-03", phone: 9, citizen: false, tag: "adult" },
  { nameAr: "تركي سلطان المطيري", nameEn: "Turki Sultan Almutairi", gender: "m", birth: "2001-05-19", phone: 10, tag: "asthma", conditions: ["ربو"] },
  { nameAr: "منيرة حمد السبيعي", nameEn: "Munirah Hamad Alsubaie", gender: "f", birth: "1954-10-12", phone: 11, tag: "sugar", conditions: ["سكري نوع ثاني"], note: "تحتاج كرسي متحرك عند الوصول" },
  { nameAr: "سلمان راشد العنزي", nameEn: "Salman Rashed Alanazi", gender: "m", birth: "1993-01-08", phone: 12, tag: "adult" },
  { nameAr: "دانة يوسف العمري", nameEn: "Dana Yousef Alamri", gender: "f", birth: "1999-12-24", phone: 13, tag: "adult" },
  { nameAr: "أحمد حسن محمود", nameEn: "Ahmed Hassan Mahmoud", gender: "m", birth: "1981-06-15", phone: 14, citizen: false, tag: "pressure", conditions: ["ضغط مرتفع"] },
  { nameAr: "العنود ماجد الرشيدي", nameEn: "Alanoud Majed Alrashidi", gender: "f", birth: "1986-02-28", phone: 15, tag: "adult" },
  { nameAr: "خالد عمر باوزير", nameEn: "Khalid Omar Bawazir", gender: "m", birth: "1970-03-03", phone: 16, tag: "sugar", conditions: ["سكري نوع ثاني"] },
  { nameAr: "شهد عادل الجهني", nameEn: "Shahad Adel Aljohani", gender: "f", birth: "2003-11-11", phone: 17, tag: "adult" },
  { nameAr: "زياد فهد الشهري", nameEn: "Ziyad Fahad Alshehri", gender: "m", birth: "2015-08-30", phone: 7, tag: "child" },
  { nameAr: "وفاء سعيد القرني", nameEn: "Wafaa Saeed Alqarni", gender: "f", birth: "1975-05-06", phone: 18, tag: "pressure", conditions: ["ضغط مرتفع"] },
  { nameAr: "بندر مشعل الشمري", nameEn: "Bandar Meshal Alshammari", gender: "m", birth: "1998-04-22", phone: 19, tag: "adult" },
  { nameAr: "أسماء طارق البلوي", nameEn: "Asma Tariq Albalawi", gender: "f", birth: "1991-10-01", phone: 20, tag: "adult" }
];

export type Episode = {
  complaint: string;
  findings: string;
  diagnosis: string;
  plan: string;
  bp?: [number, number];
  temp?: number;
  spo2?: number;
  followUp?: number;
  rx?: Pick<RxItem, "drug" | "form" | "dose" | "times" | "days">[];
};

const once = "مرة يوميًا";
const twice = "مرتين يوميًا";

export const EPISODES: Record<Tag, Episode[]> = {
  adult: [
    { complaint: "ألم بالحلق وصعوبة بلع من يومين", findings: "احتقان بالحلق بدون صديد، لا تضخم بالغدد", diagnosis: "التهاب حلق فيروسي", plan: "راحة وسوائل دافئة، يراجع إذا استمرت الحرارة", temp: 37.8, rx: [{ drug: "Paracetamol", form: "500 mg أقراص", dose: "حبة", times: "عند اللزوم، كل 6 ساعات", days: "3 أيام" }] },
    { complaint: "ألم أسفل الظهر بعد حمل شيء ثقيل", findings: "شد عضلي أسفل الظهر، لا يوجد ضعف أو تنميل بالساقين", diagnosis: "شد عضلي أسفل الظهر", plan: "كمادات دافئة، تجنب حمل الأوزان أسبوعين", bp: [122, 78], followUp: 14, rx: [{ drug: "Diclofenac", form: "جل موضعي", dose: "طبقة خفيفة", times: twice, days: "7 أيام" }] },
    { complaint: "حرقة بالمعدة بعد الأكل من أسبوعين", findings: "ألم خفيف أعلى البطن عند الضغط", diagnosis: "ارتجاع معدي", plan: "تقليل القهوة والأكل المتأخر", bp: [118, 76], followUp: 28, rx: [{ drug: "Omeprazole", form: "20 mg كبسول", dose: "كبسولة", times: "مرة يوميًا قبل الفطور", days: "28 يومًا" }] },
    { complaint: "عطاس وانسداد بالأنف كل صباح", findings: "احتقان بالأنف، الصدر سليم", diagnosis: "حساسية أنف موسمية", plan: "تجنب الغبار، غسول ملحي للأنف", spo2: 99, rx: [{ drug: "Cetirizine", form: "10 mg أقراص", dose: "حبة", times: "مرة قبل النوم", days: "14 يومًا" }, { drug: "Mometasone", form: "50 mcg بخاخ أنف", dose: "بختان بكل فتحة", times: once, days: "30 يومًا" }] },
    { complaint: "إرهاق عام وقلة تركيز", findings: "فحص عام سليم", diagnosis: "نقص فيتامين د", plan: "تعرض للشمس، إعادة التحليل بعد 3 أشهر", bp: [116, 74], followUp: 90, rx: [{ drug: "Vitamin D3", form: "50,000 IU كبسول", dose: "كبسولة", times: "مرة أسبوعيًا", days: "8 أسابيع" }] },
    { complaint: "صداع متكرر جهة واحدة مع حساسية من الضوء", findings: "فحص الأعصاب سليم", diagnosis: "صداع نصفي", plan: "تسجيل مواعيد النوبات وما يسبقها", bp: [120, 80], followUp: 30, rx: [{ drug: "Paracetamol", form: "1 g أقراص", dose: "حبة", times: "عند بداية النوبة", days: "عند اللزوم" }] }
  ],
  child: [
    { complaint: "حرارة وسعال من أمس", findings: "الصدر سليم، احتقان خفيف بالحلق", diagnosis: "نزلة برد", plan: "سوائل وراحة، مراجعة إذا زادت الحرارة عن 39", temp: 38.2, spo2: 98, rx: [{ drug: "Paracetamol", form: "240 mg/5 ml شراب", dose: "حسب الوزن", times: "كل 6 ساعات عند الحرارة", days: "3 أيام" }] },
    { complaint: "إسهال وقيء مرتين اليوم", findings: "لا علامات جفاف", diagnosis: "نزلة معوية", plan: "محلول معالجة الجفاف، وجبات خفيفة", temp: 37.4, rx: [{ drug: "Oral rehydration salts", form: "أكياس", dose: "كيس", times: "بعد كل إسهال", days: "يومان" }] },
    { complaint: "كشف دوري", findings: "النمو مناسب للعمر، الفحص سليم", diagnosis: "طفل سليم", plan: "متابعة التطعيمات", temp: 36.7, followUp: 180 }
  ],
  pressure: [
    { complaint: "متابعة الضغط، يذكر صداعًا خفيفًا صباحًا", findings: "لا تورم بالقدمين، القلب سليم", diagnosis: "ضغط مرتفع غير منضبط", plan: "تقليل الملح، قياس الضغط بالبيت يوميًا", bp: [148, 94], followUp: 30, rx: [{ drug: "Amlodipine", form: "5 mg أقراص", dose: "حبة", times: once, days: "30 يومًا" }] },
    { complaint: "متابعة الضغط، بدون شكوى", findings: "قراءات البيت بين 125 و135", diagnosis: "ضغط مرتفع منضبط", plan: "الاستمرار على نفس العلاج", bp: [128, 82], followUp: 60, rx: [{ drug: "Amlodipine", form: "5 mg أقراص", dose: "حبة", times: once, days: "60 يومًا" }] },
    { complaint: "مراجعة نتائج الدهون", findings: "الكوليسترول الضار مرتفع", diagnosis: "ارتفاع الكوليسترول", plan: "حمية ومشي نصف ساعة يوميًا", bp: [132, 84], followUp: 90, rx: [{ drug: "Atorvastatin", form: "20 mg أقراص", dose: "حبة", times: "مرة قبل النوم", days: "90 يومًا" }] }
  ],
  sugar: [
    { complaint: "متابعة السكري", findings: "التراكمي 7.9، فحص القدمين سليم", diagnosis: "سكري نوع ثاني غير منضبط", plan: "مراجعة أخصائية التغذية، قياس السكر صائمًا", bp: [134, 82], followUp: 90, rx: [{ drug: "Metformin", form: "1000 mg أقراص", dose: "حبة", times: "مرتين يوميًا مع الأكل", days: "90 يومًا" }] },
    { complaint: "متابعة السكري، يذكر دوخة قبل الغداء", findings: "السكر العشوائي 142", diagnosis: "سكري نوع ثاني منضبط", plan: "وجبة خفيفة بين الفطور والغداء", bp: [126, 78], followUp: 90, rx: [{ drug: "Metformin", form: "850 mg أقراص", dose: "حبة", times: "مرتين يوميًا مع الأكل", days: "90 يومًا" }] }
  ],
  asthma: [
    { complaint: "انسداد وألم حول الأنف من 5 أيام", findings: "ألم عند الضغط على الجيوب، الصدر سليم", diagnosis: "التهاب الجيوب الأنفية", plan: "استنشاق بخار، مراجعة إذا لم يتحسن خلال 3 أيام", temp: 37.6, spo2: 98, rx: [{ drug: "Azithromycin", form: "500 mg أقراص", dose: "حبة", times: once, days: "3 أيام" }] },
    { complaint: "كحة ليلية مع تغير الجو", findings: "صفير خفيف بالصدر", diagnosis: "ربو خفيف", plan: "البخاخ عند اللزوم، تجنب البخور", spo2: 97, followUp: 30, rx: [{ drug: "Salbutamol", form: "100 mcg بخاخ", dose: "بختان", times: "عند اللزوم", days: "30 يومًا" }] },
    { complaint: "مراجعة الربو", findings: "الصدر سليم، تحسن واضح", diagnosis: "ربو منضبط", plan: "الاستمرار على نفس الخطة", spo2: 99, followUp: 90, rx: [{ drug: "Montelukast", form: "10 mg أقراص", dose: "حبة", times: "مرة قبل النوم", days: "30 يومًا" }] }
  ]
};

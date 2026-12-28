import { ApiProblem } from "./api.js";
import type { Tx } from "./lang.js";

const TEXT: Record<string, [string, string]> = {
  offline: ["لا يوجد اتصال بالإنترنت. تأكد من الشبكة وحاول مرة ثانية.", "No internet connection. Check the network and try again."],
  server: ["حصل خطأ عندنا ولم يُحفظ التغيير. حاول مرة ثانية.", "Something failed on our side and nothing was saved. Try again."],
  signed_out: ["انتهت الجلسة. سجّل الدخول من جديد.", "Your session ended. Sign in again."],
  doctor_only: ["هذه الصفحة للطبيب فقط.", "This page is for the doctor only."],
  not_found: ["هذا العنصر لم يعد موجودًا.", "This item no longer exists."],
  invalid: ["راجع الخانات المحددة بالأحمر.", "Check the fields marked in red."],
  wrong_login: ["البريد أو كلمة المرور غير صحيحة.", "The email or password is wrong."],
  too_many_tries: ["محاولات كثيرة. انتظر ربع ساعة ثم حاول.", "Too many tries. Wait 15 minutes, then try again."],
  too_many_demos: ["فُتحت نسخ تجريبية كثيرة من جهازك. حاول بعد ساعة.", "Too many demo copies were opened from your device. Try again in an hour."],
  patient_missing: ["ملف المريض غير موجود.", "This patient file does not exist."],
  patient_exists: ["هذا المريض مسجل من قبل بنفس الاسم والجوال.", "This patient is already registered with the same name and mobile."],
  patient_booked: ["هذا المريض عنده موعد في نفس اليوم.", "This patient already has a booking that day."],
  appointment_missing: ["الموعد غير موجود.", "This booking does not exist."],
  appointment_moved_on: ["حالة المريض تغيّرت من جهاز آخر. حدّثنا الشاشة لك.", "Someone else just moved this patient. The screen is up to date now."],
  slot_taken: ["هذا الوقت حُجز للتو. اختر وقتًا آخر.", "This time was just taken. Pick another."],
  slot_past: ["هذا الوقت فات. اختر وقتًا قادمًا.", "This time has passed. Pick a later one."],
  slot_closed: ["العيادة مغلقة في هذا الوقت.", "The clinic is closed at this time."],
  slot_far: ["الحجز متاح لستة أشهر قادمة فقط.", "Bookings open six months ahead."],
  not_today: ["هذا الموعد ليس اليوم.", "This booking is not for today."],
  visit_missing: ["الزيارة غير موجودة.", "This visit does not exist."],
  visit_signed: ["الزيارة موقّعة ولا يمكن تعديلها. أضف ملحقًا بدلًا من ذلك.", "This visit is signed and cannot be edited. Add a note below it instead."],
  visit_changed: ["الزيارة مفتوحة في مكان آخر وتغيّرت هناك.", "This visit was changed in another window."],
  visit_not_empty: ["لا يمكن إلغاء زيارة فيها كتابة. وقّعها أو امسح ما كتبته.", "A visit with notes cannot be undone. Sign it, or clear what you wrote."],
  visit_open: ["وقّع الزيارة أولًا.", "Sign the visit first."],
  allergy_stop: ["في الوصفة دواء من مجموعة عند المريض حساسية منها.", "The prescription has a medicine this patient is allergic to."],
  invoice_missing: ["الفاتورة غير موجودة.", "This bill does not exist."],
  invoice_has_payments: ["لا يمكن تعديل فاتورة دُفع منها. ألغِ الدفعة أولًا.", "A bill with a payment cannot be edited. Cancel the payment first."],
  over_due: ["المبلغ أكبر من المتبقي.", "The amount is more than what is left to pay."],
  email_used: ["هذا البريد مستخدم من قبل.", "This email is already in use."],
  ai_off: ["المساعد غير مفعّل حاليًا. الأسئلة الجاهزة تعمل.", "The assistant is off right now. The ready questions still work."],
  ai_busy: ["المساعد لم يرد. حاول بعد قليل.", "The assistant did not answer. Try again shortly."],
  ai_limit: ["انتهت الحصة المجانية للمساعد اليوم، وترجع غدًا. الأسئلة الجاهزة تعمل.", "The assistant's free allowance for today is used up and returns tomorrow. The ready questions still work."],
  ai_clinic_limit: ["وصلت العيادة إلى حد الأسئلة لليوم. الأسئلة الجاهزة تعمل.", "The clinic reached today's question limit. The ready questions still work."]
};

const FIELD: Record<string, [string, string]> = {
  required: ["مطلوب", "Required"],
  invalid: ["غير صحيح", "Not valid"],
  too_long: ["النص طويل", "Too long"],
  phone: ["اكتب جوالًا مثل 0551234567", "Write a mobile such as 0551234567"],
  date: ["تاريخ غير صحيح", "Not a valid date"],
  email: ["بريد غير صحيح", "Not a valid email"],
  password: ["10 أحرف على الأقل", "At least 10 characters"],
  range: ["رقم خارج المعقول", "Out of range"],
  amount: ["اكتب مبلغًا مثل 150", "Write an amount such as 150"],
  shift_order: ["وقت النهاية يجب أن يكون بعد البداية", "The end must come after the start"]
};

export function problemText(error: unknown, tx: Tx): string {
  const code = error instanceof ApiProblem ? error.code : "server";
  return tx(...(TEXT[code] ?? TEXT.server!));
}
export const fieldText = (code: string | undefined, tx: Tx) => (code ? tx(...(FIELD[code] ?? FIELD.invalid!)) : undefined);

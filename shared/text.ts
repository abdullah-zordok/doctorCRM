/** Text helpers shared by the server and the screens. */

const ARABIC_INDIC = /[\u0660-\u0669\u06F0-\u06F9]/g;

/** Turns ٠-٩ and ۰-۹ into 0-9. */
export function latinDigits(value: string): string {
  return value.replace(ARABIC_INDIC, (d) => String(d.charCodeAt(0) & 0xf));
}

/**
 * Folds spelling differences people make when typing Arabic names,
 * so «ابراهيم» finds «إبراهيم» and «ساره» finds «سارة».
 */
export function foldArabic(value: string): string {
  return latinDigits(value)
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[\u064B-\u065F\u0670\u0640]/g, "")
    .replace(/[أإآٱ]/g, "ا")
    .replace(/ى/g, "ي")
    .replace(/ئ/g, "ي")
    .replace(/ؤ/g, "و")
    .replace(/ة/g, "ه")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();
}

/** «عبد الله» and «عبدالله» are the same name. */
export function foldName(value: string): string {
  return foldArabic(value).replace(/(^| )عبد (?=\S)/g, "$1عبد");
}

/**
 * Returns the number as +9665XXXXXXXX for Saudi mobiles, +<digits> for other
 * countries, or null when it is not a phone number.
 */
export function normalizePhone(value: string): string | null {
  let digits = latinDigits(value).replace(/[\s\-().]/g, "");
  if (!/^\+?\d+$/.test(digits)) return null;
  if (digits.startsWith("00")) digits = `+${digits.slice(2)}`;
  if (/^05\d{8}$/.test(digits)) return `+966${digits.slice(1)}`;
  if (/^5\d{8}$/.test(digits)) return `+966${digits}`;
  if (/^9665\d{8}$/.test(digits)) return `+${digits}`;
  if (digits.startsWith("+966")) return /^\+9665\d{8}$/.test(digits) ? digits : null;
  return /^\+[1-9]\d{7,14}$/.test(digits) ? digits : null;
}

/** 055 123 4567 for Saudi mobiles, unchanged otherwise. */
export function displayPhone(phone: string): string {
  const m = /^\+966(5\d)(\d{3})(\d{4})$/.exec(phone);
  return m ? `0${m[1]} ${m[2]} ${m[3]}` : phone;
}

/** Saudi national ID (starts with 1) or iqama (starts with 2), with its check digit. */
export function isValidSaudiId(value: string): boolean {
  if (!/^[12]\d{9}$/.test(value)) return false;
  let sum = 0;
  for (let i = 0; i < 10; i++) {
    let n = Number(value[i]);
    if (i % 2 === 0) {
      n *= 2;
      if (n > 9) n -= 9;
    }
    sum += n;
  }
  return sum % 10 === 0;
}

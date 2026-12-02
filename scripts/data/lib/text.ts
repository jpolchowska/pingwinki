/** Collapses whitespace only. Use for text we store: it keeps the source's own characters. */
export function normalizeSpaces(text: string): string {
  return text.replace(/ /g, ' ').replace(/\s+/g, ' ').trim();
}

/** Also unifies dashes, so source text can be matched with simple rules. Use only for parsing. */
export function cleanText(text: string): string {
  return normalizeSpaces(text).replace(/[‐-―−]/g, '-');
}

/** Lowercase text without Polish diacritics, for comparing names. */
export function foldText(text: string): string {
  return cleanText(text)
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

const EMAIL = /[\p{L}0-9._%+-]+@[\p{L}0-9.-]+\.[\p{L}]{2,}/gu;
const PHONE = /(?:\+48[\s-]?)?(?:\(?\d{2}\)?[\s-]?)?\d{3}[\s-]?\d{2,3}[\s-]?\d{2,3}/g;
const CONTACT = '[kontakt na stronie źródła]';

/** Removes e-mail addresses and phone numbers, so personal contact data never enters the database. */
export function removeContactData(text: string): string {
  return normalizeSpaces(text.replace(EMAIL, CONTACT).replace(PHONE, CONTACT));
}

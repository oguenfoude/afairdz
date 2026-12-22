export const ALGERIAN_PHONE_REGEX = /^(?:\+?213|0)[567]\d{8}$/;

/**
 * Strip separators and non-dial characters while allowing a single leading "+".
 * Accepts spaces, dashes and parentheses as typed/pasted by customers.
 */
export function sanitizePhoneInput(value: string): string {
  const raw = (value || '').trim();
  const digits = raw.replace(/\D/g, '');
  return raw.startsWith('+') ? `+${digits}` : digits;
}

export function isValidAlgerianPhone(phone: string): boolean {
  const cleaned = sanitizePhoneInput(phone);
  return ALGERIAN_PHONE_REGEX.test(cleaned);
}

/**
 * Normalize any accepted Algerian format (0XXXXXXXXX, +213XXXXXXXXX, 213XXXXXXXXX)
 * to the local sheet/SMS format 0[567]XXXXXXXX.
 */
export function normalizeAlgerianPhone(phone: string): string {
  const cleaned = sanitizePhoneInput(phone);
  const digits = cleaned.replace(/^\+/, '');
  if (digits.startsWith('213') && digits.length === 12) {
    return `0${digits.slice(3)}`;
  }
  if (digits.startsWith('0') && digits.length === 10) {
    return digits;
  }
  if (ALGERIAN_PHONE_REGEX.test(cleaned)) {
    return cleaned.startsWith('0') ? cleaned : `0${digits.slice(3)}`;
  }
  return cleaned;
}

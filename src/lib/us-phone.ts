/**
 * US phone numbers, formatted as the setter types: "8165550142" → "(816) 555-0142".
 * A leading country code (1 or +1) is dropped, and anything past 10 digits is ignored.
 */

/** The 10 digits of a US number (fewer while it's being typed). */
export function phoneDigits(input: string): string {
  const d = input.replace(/\D/g, "");
  // No US area code starts with 1, so a leading 1 ("+1 816…", "1816…") is always the country code.
  return (d.startsWith("1") ? d.slice(1) : d).slice(0, 10);
}

/** Formats what's been typed so far: "816" → "(816", "81655" → "(816) 55", 10 digits → "(816) 555-0142". */
export function formatUsPhone(input: string): string {
  const d = phoneDigits(input);
  if (d.length === 0) return "";
  if (d.length < 4) return `(${d}`;
  if (d.length < 7) return `(${d.slice(0, 3)}) ${d.slice(3)}`;
  return `(${d.slice(0, 3)}) ${d.slice(3, 6)}-${d.slice(6)}`;
}

/** A complete US number: 10 digits, and the area code and exchange can't start with 0 or 1. */
export function isValidUsPhone(input: string): boolean {
  const d = phoneDigits(input);
  return /^[2-9]\d{2}[2-9]\d{6}$/.test(d);
}

/** For tel: and sms: links and for sending on: "+18165550142". */
export function toE164(input: string): string | null {
  return isValidUsPhone(input) ? `+1${phoneDigits(input)}` : null;
}

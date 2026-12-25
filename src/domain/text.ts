// Control characters, lone surrogates and invisible direction marks.
const UNWANTED = /[\p{Cc}\p{Cs}\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu;

/** Tidy a name or label typed by a person. Running it twice gives the same result. */
export function cleanText(input: string, maxLength: number): string {
  const tidy = input.replace(UNWANTED, ' ').replace(/\s+/g, ' ').trim().normalize('NFC');
  return Array.from(tidy).slice(0, maxLength).join('').trim();
}

/** Split a pasted list of names: one per line, or separated by commas. */
export function splitNames(input: string, maxLength: number): string[] {
  return input
    .split(/[\n,;]+/)
    .map((part) => cleanText(part, maxLength))
    .filter((part) => part !== '');
}

/** A gentle prompt, not a rule: two capitalised words often means a full name. */
export function looksLikeFullName(name: string): boolean {
  return /^\p{Lu}\p{Ll}+ \p{Lu}[\p{Ll}'’-]+$/u.test(name);
}

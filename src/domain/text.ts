// Control characters, lone surrogates and invisible direction marks.
const UNWANTED = /[\p{Cc}\p{Cs}\u061C\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu;

/*
 * What the first release removed. Saved data and backups are checked against
 * this, so that tightening the list above never makes them unreadable. Do not
 * add to it.
 */
const UNWANTED_AT_FIRST = /[\p{Cc}\p{Cs}\u200B\u200E\u200F\u202A-\u202E\u2066-\u2069\uFEFF]/gu;

// Joiners, fillers and the like. They matter inside some names, so they are only
// refused when there is nothing visible with them. U+2800 is the blank braille cell.
const SHOWS_NOTHING = /^[\p{Default_Ignorable_Code_Point}\u2800\s]*$/u;

function tidy(input: string, unwanted: RegExp, maxLength: number): string {
  const spaced = input.replace(unwanted, ' ').replace(/\s+/g, ' ').trim().normalize('NFC');
  return Array.from(spaced).slice(0, maxLength).join('').trim();
}

/** Tidy a name or label typed by a person. Running it twice gives the same result. */
export function cleanText(input: string, maxLength: number): string {
  const result = tidy(input, UNWANTED, maxLength);
  return SHOWS_NOTHING.test(result) ? '' : result;
}

/** True if some release of the app could have saved this name or label. */
export function couldHaveBeenSaved(value: string, maxLength: number): boolean {
  return value !== '' && tidy(value, UNWANTED_AT_FIRST, maxLength) === value;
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

// Sheet names as Excel accepts them: none of \ / ? * [ ] :, no control
// characters, no apostrophe at either end, 1 to 31 characters, unique
// ignoring case.

const FORBIDDEN = /[\\/?*[\]:\x00-\x1F￾￿]/g;
const EDGE_APOSTROPHES = /^'+|'+$/g;
export const MAX_SHEET_NAME = 31;

/**
 * Cuts text to `max` UTF-16 units without splitting a surrogate pair.
 */
function cut(text: string, max: number): string {
  if (text.length <= max) {
    return text;
  }
  let end = max;
  const last = text.charCodeAt(end - 1);
  if (last >= 0xd800 && last <= 0xdbff) {
    end--;
  }
  return text.slice(0, end);
}

/**
 * Removes the characters Excel forbids in a sheet name, the apostrophes at
 * either end and the surrounding spaces, and cuts the result to 31
 * characters. A name with nothing left becomes `fallback`.
 */
export function cleanSheetName(name: unknown, fallback = 'Sheet1'): string {
  let text = typeof name === 'string' ? name : name == null ? '' : String(name);
  text = text
    .replace(FORBIDDEN, '')
    .trim()
    .replace(EDGE_APOSTROPHES, '')
    .trim();
  text = cut(text, MAX_SHEET_NAME).replace(EDGE_APOSTROPHES, '').trim();
  return text || fallback;
}

/**
 * Cleans every name (an empty one becomes `Sheet<n>`, n its position from 1)
 * and makes them unique ignoring case: a name already taken gets ` (2)`,
 * ` (3)`, …, cutting the name so the result still fits 31 characters.
 * Earlier names keep theirs.
 */
export function makeUniqueSheetNames(names: unknown[]): string[] {
  const taken = new Set<string>();
  const result: string[] = [];
  for (let i = 0; i < names.length; i++) {
    const base = cleanSheetName(names[i], 'Sheet' + (i + 1));
    let name = base;
    let n = 1;
    while (taken.has(name.toUpperCase())) {
      n++;
      const suffix = ' (' + n + ')';
      name =
        cut(base, MAX_SHEET_NAME - suffix.length).replace(
          EDGE_APOSTROPHES,
          '',
        ) + suffix;
    }
    taken.add(name.toUpperCase());
    result.push(name);
  }
  return result;
}

/**
 * A sheet name quoted for a formula or defined name: `'My sheet'!`.
 */
export function quoteSheetName(name: string): string {
  return "'" + name.replace(/'/g, "''") + "'";
}

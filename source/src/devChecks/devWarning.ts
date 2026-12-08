/**
 * Console warnings about likely mistakes, for the people who use the library.
 *
 * Everything in this folder is only called behind `__DEV_CHECKS__`
 * (globals.d.ts), so production bundles have none of it.
 *
 * To add a check:
 * - give it a code here and an entry on the docs page
 *   www/content/docs/reference/error-codes.page.md, which the warning links to;
 * - add a piece of its message to build/dev-only-strings.cjs;
 * - report a mistake only when you are sure about it: wait, or say nothing,
 *   when the page can still be loading or the grid can be hidden on purpose.
 */
import { DEV_HINTS } from './devHints';

export type DevWarningCode = 'CSS001' | 'DS002' | 'LAYOUT001' | 'PROP001';

/**
 * A page with a hundred wrong grids gets the message a few times, not a
 * hundred times.
 */
const MAX_WARNINGS_PER_CODE = 5;

const counts: Partial<Record<DevWarningCode, number>> = {};
const reportedNames = /* @__PURE__ */ new Set<string>();
const reportedObjects = /* @__PURE__ */ new WeakMap<
  object,
  Set<DevWarningCode>
>();

function isFirstReport(code: DevWarningCode, about: object | string) {
  if (typeof about === 'string') {
    const name = `${code}:${about}`;
    if (reportedNames.has(name)) {
      return false;
    }
    reportedNames.add(name);
    return true;
  }
  const codes = reportedObjects.get(about);
  if (codes?.has(code)) {
    return false;
  }
  if (codes) {
    codes.add(code);
  } else {
    reportedObjects.set(about, new Set([code]));
  }
  return true;
}

/**
 * Writes a warning to the console: once for each thing it is `about` (a grid,
 * a data source, the name of a prop).
 *
 * `console.warn`, not `console.error`: some tools open an overlay on top of
 * the page for an error.
 */
export function devWarning(options: {
  code: DevWarningCode;
  /** what is wrong and how to fix it; without the code and the docs link */
  message: string;
  about: object | string;
  /** logged after the message: an element or a row to look at */
  details?: unknown[];
}) {
  const { code, message, about, details = [] } = options;
  const count = counts[code] ?? 0;
  if (count >= MAX_WARNINGS_PER_CODE || !isFirstReport(code, about)) {
    return;
  }
  counts[code] = count + 1;
  console.warn(
    `[Infinite Table] ${code}: ${message}\n\nMore about it: ${DEV_HINTS.docsUrl}#${code}\n`,
    ...details,
  );
}

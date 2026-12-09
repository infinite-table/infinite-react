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
import type { DebugWarningPayload } from '../components/InfiniteTable/types/DevTools';
import { getDebugChannel } from '../utils/debugChannel';
import { INSTANCES, updateDevToolsForInstance } from '../utils/debugModeUtils';
import { debug } from '../utils/debugPackage';
import { DEV_HINTS } from './devHints';

/** each one has an entry on www/content/docs/reference/error-codes.page.md */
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

/**
 * The warnings about grids with a `debugId`, by `debugId`: the devtools
 * extension shows them in the Warnings section of the grid
 * (devToolsConnection.ts sends them with the rest of the grid's state).
 */
export const DEV_WARNINGS_FOR_DEVTOOLS = /* @__PURE__ */ new Map<
  string,
  Map<DevWarningCode, DebugWarningPayload>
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
 * Reports a warning once for each thing it is `about` (a grid, a data source,
 * the name of a prop):
 * - as a message of the debug package, on the channel
 *   `IT:DebugID=<debugId>:DevWarning:<code>`, like the other channels of a
 *   grid (`DebugID=undefined` without a `debugId`). Its listeners
 *   (`debug.onLogIntent`) get it, the devtools extension among them, and can
 *   mute it with `preventDefault()`;
 * - then, unless muted, to the console;
 * - to the Warnings section of the grid in the devtools extension, when it
 *   has a `debugId`.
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
  /** of the grid or the data source it is about */
  debugId?: string;
}) {
  const { code, about, details = [], debugId } = options;
  const count = counts[code] ?? 0;
  if (count >= MAX_WARNINGS_PER_CODE || !isFirstReport(code, about)) {
    return;
  }
  counts[code] = count + 1;

  const docsUrl = `${DEV_HINTS.docsUrl}#${code}`;
  const message = `[Infinite Table] ${code}: ${options.message}\n\nMore about it: ${docsUrl}\n`;

  const logger = debug(`IT:${getDebugChannel(debugId, `DevWarning:${code}`)}`);
  // printed below, whatever `debug.enable` says, and with the details: an
  // element or a row, which the listeners don't get
  logger.enabled = false;
  const muted = !logger(message);

  if (debugId) {
    showInDevTools(debugId, {
      code,
      message,
      type: 'warning',
      status: 'new',
      debugId,
    });
  }

  if (!muted) {
    console.warn(message, ...details);
  }
}

function showInDevTools(debugId: string, warning: DebugWarningPayload) {
  let warnings = DEV_WARNINGS_FOR_DEVTOOLS.get(debugId);
  if (!warnings) {
    warnings = new Map();
    DEV_WARNINGS_FOR_DEVTOOLS.set(debugId, warnings);
  }
  warnings.set(warning.code as DevWarningCode, warning);

  // a grid that isn't connected yet sends them when it connects
  if (INSTANCES.has(debugId)) {
    // some warnings are found while a component renders: update after it
    queueMicrotask(() => updateDevToolsForInstance(debugId));
  }
}

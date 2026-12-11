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
// Few imports: low-level modules (multisort, valueFormat) import this one,
// and tests import those from the source. The DevTools get the warnings
// through the debug package (devToolsConnection.ts).
import { getDebugChannel } from '../utils/debugChannel';
import { debug } from '../utils/debugPackage';
import { DEV_HINTS } from './devHints';

/** each one has an entry on www/content/docs/reference/error-codes.page.md */
export type DevWarningCode =
  // the grid looks broken
  | 'CSS001'
  | 'LAYOUT001'
  | 'DS002'
  | 'DS003'
  | 'PROP001'
  | 'PROP004'
  // the data and the columns
  | 'DS001'
  | 'DS010'
  | 'DS011'
  | 'DS012'
  | 'DS013'
  | 'SORT001'
  | 'FILTER001'
  | 'COL001'
  | 'COL002'
  | 'COL003'
  | 'COL010'
  | 'COL011'
  | 'DEPR001'
  // props
  | 'PROP002'
  | 'PROP003'
  // editing and the api
  | 'EDIT001'
  | 'API001'
  | 'API002'
  | 'API003'
  | 'API004'
  | 'API005'
  | 'API006';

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
 * Reports a warning once for each thing it is `about` (a grid, a data source,
 * the name of a prop):
 * - as a message of the debug package, on the channel
 *   `IT:DebugID=<debugId>:DevWarning:<code>`, like the other channels of a
 *   grid (`DebugID=undefined` without a `debugId`). Its listeners
 *   (`debug.onLogIntent`) get it, the devtools extension among them, and can
 *   mute it with `preventDefault()`;
 * - then, unless muted, to the console.
 *
 * The devtools extension shows them in the Warnings section of a grid with a
 * `debugId` too: devToolsConnection.ts listens to the channels.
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
  /**
   * For what can be on purpose: printed only when its channel is turned on
   * (`localStorage.debug`), like the other debug messages. The listeners and
   * the devtools get it either way.
   */
  quiet?: boolean;
  /** `error` for a failure, not a mistake: `console.error` */
  level?: 'warn' | 'error';
  /** reported every time, not once (a failure, like DS013) */
  repeat?: boolean;
}) {
  const { code, about, details = [], debugId, quiet, level, repeat } = options;
  if (!repeat) {
    const count = counts[code] ?? 0;
    if (count >= MAX_WARNINGS_PER_CODE || !isFirstReport(code, about)) {
      return;
    }
    counts[code] = count + 1;
  }

  const docsUrl = `${DEV_HINTS.docsUrl}#${code}`;
  const message = `[Infinite Table] ${code}: ${options.message}\n\nMore about it: ${docsUrl}\n`;

  const logger = debug(`IT:${getDebugChannel(debugId, `DevWarning:${code}`)}`);
  // printed below, whatever `debug.enable` says, and with the details: an
  // element or a row, which the listeners don't get. A quiet one is printed
  // by the debug package, when its channel is turned on.
  logger.enabled = quiet ? undefined : false;
  const muted = !logger(message);

  if (!muted && !quiet) {
    if (level === 'error') {
      console.error(message, ...details);
    } else {
      console.warn(message, ...details);
    }
  }
}

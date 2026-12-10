import { buildSubscriptionCallback } from '../components/utils/buildSubscriptionCallback';
import { DeepMap } from './DeepMap';
import { getGlobal } from './getGlobal';
import { epochNow } from './now';

// colors take from the `debug` package on npm
const COLORS = [
  // '#0000CC',
  // '#0000FF',
  // '#0033CC',
  // '#0033FF',
  '#0066CC',
  '#0066FF',
  '#0099CC',
  '#0099FF',
  '#00CC00',
  '#00CC33',
  '#00CC66',
  '#00CC99',
  '#00CCCC',
  '#00CCFF',
  '#3300CC',
  '#3300FF',
  '#3333CC',
  '#3333FF',
  '#3366CC',
  '#3366FF',
  '#3399CC',
  '#3399FF',
  '#33CC00',
  '#33CC33',
  '#33CC66',
  '#33CC99',
  '#33CCCC',
  '#33CCFF',
  '#6600CC',
  '#6600FF',
  '#6633CC',
  '#6633FF',
  '#66CC00',
  '#66CC33',
  '#9900CC',
  '#9900FF',
  '#9933CC',
  '#9933FF',
  '#99CC00',
  '#99CC33',
  '#CC0000',
  '#CC0033',
  '#CC0066',
  '#CC0099',
  '#CC00CC',
  '#CC00FF',
  '#CC3300',
  '#CC3333',
  '#CC3366',
  '#CC3399',
  '#CC33CC',
  '#CC33FF',
  '#CC6600',
  '#CC6633',
  '#CC9900',
  '#CC9933',
  '#CCCC00',
  '#CCCC33',
  '#FF0000',
  '#FF0033',
  '#FF0066',
  '#FF0099',
  '#FF00CC',
  '#FF00FF',
  '#FF3300',
  '#FF3333',
  '#FF3366',
  '#FF3399',
  '#FF33CC',
  '#FF33FF',
  '#FF6600',
  '#FF6633',
  '#FF9900',
  '#FF9933',
  '#FFCC00',
  '#FFCC33',
];

const COLOR_SYMBOL = Symbol('color');
const USED_COLORS_MAP = new WeakMap<string[], number[]>();

/**
 * What the listeners of `debug.onLogIntent` get: one object for each message,
 * the same one for all the listeners.
 */
export type DebugLogIntent = {
  channel: string;
  /** what was passed to the logger */
  args: any[];
  color: string;
  timestamp: number;
  /**
   * The message isn't printed. The listeners after this one still get it,
   * with `defaultPrevented` set. It can't be undone.
   */
  preventDefault: () => void;
  /** a listener called `preventDefault()` */
  readonly defaultPrevented: boolean;
};

const GLOBAL_LOG_INTENT = buildSubscriptionCallback<DebugLogIntent>();

function initUsedColors(colors = COLORS) {
  USED_COLORS_MAP.set(
    colors,
    colors.map((_) => 0),
  );
}

initUsedColors();

const getNextColor = (colors = COLORS) => {
  let usedColors: number[] = [];

  // whenever we have a new set of colors
  // we need to have a new array for counting which colors are used
  // this is the usedColors array
  if (USED_COLORS_MAP.has(colors)) {
    usedColors = USED_COLORS_MAP.get(colors)!;
  } else {
    usedColors = colors.map((_) => 0);
    USED_COLORS_MAP.set(colors, usedColors);
  }

  // get index of min value
  const index = usedColors.reduce(
    (iMin, x, i, arr) => (x < arr[iMin] ? i : iMin),
    0,
  );
  if (usedColors[index] != undefined) {
    usedColors[index]++;
  }
  return colors[index] ?? colors[0] ?? COLORS[0];
};

export type DebugLogger = {
  /**
   * Logs the message, if the channel is turned on. Returns false when a
   * listener of `debug.onLogIntent` called `preventDefault()`: the code that
   * logs can then skip what it does besides logging.
   */
  (...args: any[]): boolean;
  extend: (channelName: string) => DebugLogger;
  color: (colorName: string, ...message: string[]) => [string, string];
  /**
   * Whether the messages of this logger are printed. Reading it always gives
   * a boolean. Set it to `true` or `false` to decide for this logger whatever
   * the pattern says, and back to `undefined` to follow the pattern again.
   */
  enabled: boolean | undefined;
  channel: string;
  destroy: () => void;
  logFn: undefined | ((...args: any[]) => void);
};

const CHANNEL_SEPARATOR = ':';
const CHANNEL_WILDCARD = '*';
const CHANNEL_DEEP_WILDCARD = '**';
const CHANNEL_NEGATION_CHAR = '-';
const STORAGE_SEPARATOR = ',';
const STORAGE_KEY = 'debug';

const STORAGE_DIFF_KEY = 'diffdebug';
const DEFAULT_LOG_DIFF = false;

const loggers = new DeepMap<string, DebugLogger>();

const enabledChannelsCache = new Map<string, boolean>();

/**
 * Returns whether the channel matches the token. Both are compared part by
 * part (the parts are separated by ":"). A token can have any number of
 * wildcard parts, of two kinds:
 *
 *  - `*` stands for one or more parts of the channel: "a:*" matches "a:b" and
 *    "a:b:c" but not "a"; "a:*:x" matches "a:b:x" and "a:b:c:x" but not "a:x"
 *    or "a:b:zx".
 *  - `**` stands for zero or more parts: "a:**" matches "a", "a:b" and
 *    "a:b:c"; "a:**:x" matches "a:x", "a:b:x" and "a:b:c:x".
 *
 * @param channelParts the parts of a specific channel like "a:b:c" - no wildcards
 * @param tokenParts the parts of a token like "a:b:c", "d:x:*", "d:**:f" or "*" - no negation, no commas
 */
function matchChannelParts(channelParts: string[], tokenParts: string[]) {
  const channelLen = channelParts.length;

  // matches[i] tells whether the channel parts from index i on match the
  // token parts from the current one on. We start after the last token part
  // (only "no channel parts left" matches that) and go back one token part
  // at a time.
  let matches: boolean[] = new Array(channelLen + 1).fill(false);
  matches[channelLen] = true;

  for (let tokenIndex = tokenParts.length - 1; tokenIndex >= 0; tokenIndex--) {
    const tokenPart = tokenParts[tokenIndex];
    const current: boolean[] = new Array(channelLen + 1).fill(false);

    for (let i = channelLen; i >= 0; i--) {
      const hasPart = i < channelLen;

      if (tokenPart === CHANNEL_DEEP_WILDCARD) {
        // covers nothing, or this part and then whatever it covers next
        current[i] = matches[i] || (hasPart && current[i + 1]);
      } else if (tokenPart === CHANNEL_WILDCARD) {
        // covers this part, and then either stops or goes on
        current[i] = hasPart && (matches[i + 1] || current[i + 1]);
      } else {
        current[i] = hasPart && channelParts[i] === tokenPart && matches[i + 1];
      }
    }

    matches = current;
  }

  return matches[0];
}

/**
 * Returns whether the specified channel is targeted by the token.
 *
 * @param channel A specific channel like "a:b:c" - cannot contain wildcards
 * @param token a token like "a:b:c" or "d:x:*" or "d:**:f" or "*" - can contain wildcards, but not negation or comma separated values
 */
function isChannelTargeted(channel: string, token: string) {
  return matchChannelParts(
    channel.split(CHANNEL_SEPARATOR),
    token.split(CHANNEL_SEPARATOR),
  );
}

/**
 * Returns whether logging is enabled for a specific channel
 *
 * The most specific token that matches the channel decides: a token without
 * wildcards wins over one with wildcards, and between two tokens with
 * wildcards the one with more named parts wins. When two tokens are equally
 * specific, the negated one ("-a:b") wins. The order of the tokens doesn't
 * matter.
 *
 * @param channel the name of a specific channel like "a:b:c" - cannot contain wildcards
 * @param permissions we accept values like "a:b:c,d:e:f,d:x:*,-d:x:y" - multiple tokens separated by a comma (spaces around them are ignored). can also contain wildcards and negations
 * @returns boolean
 */
export function isChannelEnabled(
  channel: string,
  permissions: string,
): boolean {
  const cacheKey = `channel=${channel}_permissions=${permissions}`;

  if (enabledChannelsCache.has(cacheKey)) {
    return enabledChannelsCache.get(cacheKey)!;
  }

  const channelParts = channel.split(CHANNEL_SEPARATOR);
  const permissionTokens = permissions.split(STORAGE_SEPARATOR);

  let enabled = false;
  let bestSpecificity = -1;

  for (let i = 0; i < permissionTokens.length; i++) {
    let token = permissionTokens[i].trim();

    const negated = token.startsWith(CHANNEL_NEGATION_CHAR);

    if (negated) {
      token = token.substring(CHANNEL_NEGATION_CHAR.length);
    }
    if (!token) {
      continue;
    }

    const tokenParts = token.split(CHANNEL_SEPARATOR);

    if (!matchChannelParts(channelParts, tokenParts)) {
      continue;
    }

    const namedPartsCount = tokenParts.filter(
      (part) => part !== CHANNEL_WILDCARD && part !== CHANNEL_DEEP_WILDCARD,
    ).length;
    const specificity =
      namedPartsCount === tokenParts.length ? Infinity : namedPartsCount;

    if (
      specificity > bestSpecificity ||
      (specificity === bestSpecificity && negated)
    ) {
      bestSpecificity = specificity;
      enabled = !negated;
    }
  }

  enabledChannelsCache.set(cacheKey, enabled);

  return enabled;
}

/**
 * `localStorage.getItem(key)`, or null where there's no storage. Reading
 * `localStorage` throws in a sandboxed iframe without `allow-same-origin`, and
 * where the browser blocks the storage of the site - this runs when the
 * package is imported, so it must not throw there.
 */
function readStorage(key: string): string | null {
  try {
    return getGlobal()?.localStorage?.getItem(key) ?? null;
  } catch {
    return null;
  }
}

const getStorageKeyValue = () => debug.enable ?? readStorage(STORAGE_KEY) ?? '';

const getDiffStorageKeyValue = () =>
  debug.diffenable ?? readStorage(STORAGE_DIFF_KEY) ?? `${DEFAULT_LOG_DIFF}`;

let storageKeyValue = '';
let logDiffs = DEFAULT_LOG_DIFF;

function updateStorageKeyValue(value: string) {
  logDiffs = `${getDiffStorageKeyValue()}` == 'true';
  if (storageKeyValue === value) {
    return;
  }
  storageKeyValue = value;
  enabledChannelsCache.clear();
}

let listeningToStorage = false;

/**
 * Another tab changing the storage keys is picked up via the "storage" event.
 * One listener is enough, no matter how many loggers are created.
 */
function listenToStorage() {
  if (listeningToStorage) {
    return;
  }
  const globalObject = getGlobal();

  if (!globalObject || typeof globalObject.addEventListener !== 'function') {
    return;
  }
  listeningToStorage = true;
  globalObject.addEventListener('storage', function () {
    updateStorageKeyValue(getStorageKeyValue());
  });
}

function debugPackage(channelName: string): any {
  updateStorageKeyValue(getStorageKeyValue());
  listenToStorage();

  function debugFactory(channelName: string, parentChannel?: string): any {
    const channel = parentChannel
      ? `${parentChannel}${CHANNEL_SEPARATOR}${channelName}`
      : channelName;

    const channelParts = channel.split(CHANNEL_SEPARATOR);

    const foundLogger = loggers.get(channelParts);
    if (foundLogger) {
      return foundLogger;
    }

    const parentLogger = loggers.get(channelParts.slice(0, -1));

    const defaultLogFn =
      (parentLogger ? parentLogger.logFn : debug.logFn) ?? defaultLogger;
    let logFn = defaultLogFn;

    let enabled: boolean | undefined;
    let lastMessageTimestamp: number = 0;
    const isEnabled = () =>
      enabled ?? isChannelEnabled(channel, storageKeyValue);

    const color = getNextColor(debug.colors);

    const logger = Object.defineProperties(
      (...args: any[]) => {
        const intentListenersCount = GLOBAL_LOG_INTENT.getListenersCount();

        let now;
        if (intentListenersCount > 0) {
          now = now ?? epochNow();

          const intent: DebugLogIntent = {
            color,
            channel,
            args,
            timestamp: now,
            defaultPrevented: false,
            preventDefault: () => {
              (intent as { defaultPrevented: boolean }).defaultPrevented = true;
            },
          };
          GLOBAL_LOG_INTENT(intent);

          if (intent.defaultPrevented) {
            return false;
          }
        }
        if (isEnabled()) {
          now = now ?? epochNow();
          if (lastMessageTimestamp && logDiffs) {
            const diff = now - lastMessageTimestamp;

            logFn(`%c[${channel}]`, `color: ${color}`, `+${diff}ms:`);
          }
          lastMessageTimestamp = now;

          const argsToLog: any[] = [];

          let textWithColors: boolean | undefined = undefined;

          args.forEach((arg) => {
            // null and undefined are valid things to log
            if (arg?.[COLOR_SYMBOL]) {
              if (textWithColors === undefined) {
                textWithColors = true;
              }
              argsToLog.push(...arg);
            } else {
              if (typeof arg !== 'string' && typeof arg !== 'number') {
                textWithColors = false;
                return;
              }
              argsToLog.push(`${arg}%s`);
            }
          });

          if (textWithColors) {
            // args only have text
            // and at least one of the arg has colors
            const theArgs = [
              `%c[${channel}]%c %s`,
              `color: ${color}`,
              '',
              ...argsToLog,
              '',
            ];

            logFn(...theArgs);
          } else {
            logFn(`%c[${channel}]%c %s`, `color: ${color}`, '', ...args);
          }
        }
        return true;
      },
      {
        channel: {
          value: channel,
        },
        color: {
          value: (colorName: string, ...args: string[]) => {
            const result = [
              `%c${args.join(' ')}%c%s`,
              `color: ${colorName}`,
              '',
            ];

            result.toString = () => args.join(' ');

            // @ts-ignore ignore
            result[COLOR_SYMBOL] = true;

            return result;
          },
        },
        extend: {
          value: (nextChannel: string) => {
            return debugFactory(nextChannel, channel);
          },
        },
        enabled: {
          get: () => isEnabled(),
          set: (value: boolean | undefined) => {
            enabled = value;
          },
        },
        logFn: {
          configurable: false,
          get: () => logFn,
          set: (fn) => {
            logFn = fn ?? defaultLogFn;
          },
        },
        destroy: {
          value: () => {
            loggers.delete(channelParts);
          },
        },
      },
    ) as DebugLogger;

    loggers.set(channelParts, logger);

    return logger;
  }

  return debugFactory(channelName);
}

const defaultLogger = console.log.bind(console);

let GLOBAL_ENABLE: string | undefined = undefined;

Object.defineProperty(debugPackage, 'enable', {
  get: () => GLOBAL_ENABLE,
  set: (value: string | undefined) => {
    GLOBAL_ENABLE = value;
    updateStorageKeyValue(getStorageKeyValue());
  },
});

const debug = debugPackage as {
  (channelName: string): DebugLogger;
  colors: string[];
  /**
   * The pattern of the channels that are printed. While it is `undefined`
   * (the initial value), the pattern is read from `localStorage.debug`.
   */
  enable: string | undefined;
  diffenable: string | boolean;
  logFn: DebugLogger['logFn'];
  destroyAll: () => void;
  isChannelEnabled: typeof isChannelEnabled;
  /**
   * Calls `fn` for every message on a channel that matches `channel`, printed
   * or not: before it is printed, in the order the listeners were added.
   * Returns the function that removes the listener.
   */
  onLogIntent: (
    channel: string,
    fn: (intent: DebugLogIntent) => void,
  ) => VoidFunction;
};

debug.colors = COLORS;
debug.logFn = defaultLogger;

const onLogIntentGlobal: (typeof debug)['onLogIntent'] = (
  intentChannel,
  fn,
) => {
  return GLOBAL_LOG_INTENT.onChange((intent) => {
    if (!intent) {
      return;
    }
    const { channel } = intent;

    if (isChannelTargeted(channel, intentChannel)) {
      try {
        // the same object for all the listeners, so they see `preventDefault()`
        fn(intent);
      } catch (error) {
        // an error in a listener must not reach the code that logged
        // nor stop the other listeners or the printing of the message
        console.error(
          `A listener registered with debug.onLogIntent("${intentChannel}") threw an error while handling a message on channel "${channel}".`,
          error,
        );
      }
    }
  });
};

debug.onLogIntent = onLogIntentGlobal;
debug.isChannelEnabled = isChannelEnabled;

debug.destroyAll = () => {
  initUsedColors();
  initUsedColors(debug.colors);
  loggers.clear();
  enabledChannelsCache.clear();
};

if (__DEV__) {
  (globalThis as any).debugPackage = debug;
}

export { debug };

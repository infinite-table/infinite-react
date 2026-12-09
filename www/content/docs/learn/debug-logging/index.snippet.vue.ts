// Code shown on the Vue version of index.page.md (Debug Logging): the sibling
// of index.snippet.tsx, with the same `#region` names. Type-checked with
// vue-tsc against the current source.


export function fromTheConsole() {
  //#region enable-local-storage
  // in the browser console
  localStorage.debug = 'IT:*';

  // then reload the page
  //#endregion

  //#region disable-local-storage
  localStorage.removeItem('debug');

  // then reload the page
  //#endregion

  //#region patterns
  // more than one token, separated by commas
  localStorage.debug = 'IT:*:dataParams:*, app:orders';

  // everything Infinite Table logs, except the messages about CSS variables
  localStorage.debug = 'IT:*, -IT:CSSVariableWatch:*';

  // one grid: the one with debugId="team"
  localStorage.debug = 'IT:DebugID=team:*';
  //#endregion

  //#region diff-local-storage
  localStorage.diffdebug = 'true';
  localStorage.debug = 'IT:*';

  // then reload the page
  //#endregion

  //#region enable-own-logger
  localStorage.debug = 'app:orders:**';
  //#endregion
}

//#region enable-in-code
import { debug } from '@infinite-table/infinite-vue';

// print everything Infinite Table logs
debug.enable = 'IT:*';

// print nothing
debug.enable = '';

// use localStorage.debug again
debug.enable = undefined;
//#endregion

export function testAPattern() {
  //#region is-channel-enabled
  debug.isChannelEnabled('app:orders', 'app:*'); // true
  debug.isChannelEnabled('app', 'app:*'); // false
  debug.isChannelEnabled('app', 'app:**'); // true
  debug.isChannelEnabled('app:orders', '*, -app:orders'); // false
  //#endregion
}

export function timeBetweenMessages() {
  //#region diff
  debug.diffenable = true;
  // set `enable` after it: that is when `diffenable` is read
  debug.enable = 'IT:*';
  //#endregion
}

declare function sendToLogServer(entry: {
  channel: string;
  time: number;
  message: string;
}): void;

export function listen() {
  //#region on-log-intent
  const unsubscribe = debug.onLogIntent(
    'IT:*',
    ({ channel, args, timestamp }) => {
      sendToLogServer({
        channel,
        time: timestamp,
        message: args.map(String).join(' '),
      });
    },
  );

  // when you no longer need the messages
  unsubscribe();
  //#endregion
}

export function muting() {
  //#region prevent-default
  // keep the CSS variable messages out of the console,
  // also when localStorage.debug turns them on
  debug.onLogIntent('IT:CSSVariableWatch:*', (intent) => {
    intent.preventDefault();
  });
  //#endregion

  //#region mute-dev-warnings
  // no development warnings in the console
  debug.onLogIntent('IT:*:DevWarning:*', (intent) => {
    intent.preventDefault();
  });
  //#endregion
}

export function ownLoggers() {
  //#region own-logger
  const log = debug('app:orders');

  log('loaded', 250, 'orders');

  // the channel of this one is "app:orders:save"
  const logSave = log.extend('save');

  logSave('saving order', 12);
  //#endregion

  //#region logger-color
  logSave(logSave.color('red', 'failed'), 'for order', 12);
  //#endregion

  //#region logger-enabled
  if (log.enabled) {
    // build an expensive message only when it gets printed
    log('totals', JSON.stringify({ count: 250, value: 18200 }));
  }

  // print the messages of this logger, whatever the pattern is
  log.enabled = true;

  // follow the pattern again
  log.enabled = undefined;
  //#endregion

  //#region log-fn
  // this logger prints with console.warn
  logSave.logFn = console.warn.bind(console);

  // the loggers created from now on print with console.debug
  debug.logFn = console.debug.bind(console);
  //#endregion
}

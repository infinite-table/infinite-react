import { debug } from './debugPackage';

export interface LogFn {
  /** false when a listener of `debug.onLogIntent` prevented the message */
  (...args: any[]): boolean;
  extend: (channelName: string) => LogFn;
}
export const dbg = (channelName?: string) => {
  const result = debug(
    channelName ? `IT:${channelName}:TYPE=debug` : 'IT:TYPE=debug',
  );

  result.logFn = console.log.bind(console);

  return result;
};

export const err = (channelName?: string) => {
  const result = debug(
    channelName ? `IT:${channelName}:TYPE=error` : 'IT:TYPE=error',
  );

  result.logFn = console.error.bind(console);

  return result;
};

const emptyLogFn = () => true;
emptyLogFn.extend = () => emptyLogFn;

export class Logger {
  debug: LogFn;
  error: LogFn;

  constructor(channelName: string) {
    this.debug = emptyLogFn;
    this.error = emptyLogFn;
    if (__DEV__) {
      this.debug = dbg(channelName);
      this.error = err(channelName);
    }
  }
}

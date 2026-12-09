import { debug } from '@src/utils/debugPackage';
import { test, expect } from '@playwright/test';

/**
 * A clean start: no loggers, the given pattern, and what gets printed
 * collected in the returned array (one entry per call of the log function).
 */
function setup(pattern: string) {
  debug.destroyAll();
  debug.enable = pattern;

  const printed: any[][] = [];
  debug.logFn = (...args: any[]) => {
    printed.push(args);
  };
  return printed;
}

/** the values of a printed message, without the channel prefix and its styles */
const valuesOf = (printedArgs: any[]) => printedArgs.slice(3);

export default test.describe.parallel('debug - loggers', () => {
  test('a logger prints the channel and then the values', () => {
    const printed = setup('app');
    const log = debug('app');
    const value = { a: 1 };

    log('text', 12, value, true, [1, 2]);

    expect(printed.length).toBe(1);
    expect(printed[0][0]).toBe('%c[app]%c %s');
    expect(printed[0][1]).toMatch(/^color: /);
    expect(printed[0][2]).toBe('');
    expect(valuesOf(printed[0])).toEqual(['text', 12, value, true, [1, 2]]);
    // objects are passed on as they are, not copied or turned into text
    expect(printed[0][5]).toBe(value);
  });

  test('a logger that is not enabled prints nothing', () => {
    const printed = setup('other');
    const log = debug('app');

    log('text');
    log();
    log(null, undefined, {});

    expect(printed).toEqual([]);
    expect(log.enabled).toBe(false);
  });

  test('null and undefined can be logged', () => {
    const printed = setup('app');
    const log = debug('app');

    expect(() => log(null)).not.toThrow();
    expect(() => log(undefined)).not.toThrow();
    expect(() => log('value is', undefined)).not.toThrow();
    expect(() => log('value is', null, 'really')).not.toThrow();
    expect(() => log(undefined, null, undefined)).not.toThrow();
    expect(() => log()).not.toThrow();

    expect(printed.map(valuesOf)).toEqual([
      [null],
      [undefined],
      ['value is', undefined],
      ['value is', null, 'really'],
      [undefined, null, undefined],
      [],
    ]);
  });

  test('null and undefined next to colored text', () => {
    const printed = setup('app');
    const log = debug('app');

    expect(() => log(log.color('red', 'failed'), null)).not.toThrow();
    expect(() => log(undefined, log.color('red', 'failed'))).not.toThrow();
    expect(printed.length).toBe(2);
    expect(printed[0][0]).toBe('%c[app]%c %s');
    expect(printed[1][0]).toBe('%c[app]%c %s');
  });

  test('other falsy and unusual values can be logged', () => {
    const printed = setup('app');
    const log = debug('app');
    const symbol = Symbol('s');
    const fn = () => {};
    const error = new Error('boom');
    const frozen = Object.freeze({ a: 1 });
    const noProto = Object.create(null);

    [0, '', false, NaN, symbol, fn, error, frozen, noProto, 10n].forEach(
      (value) => {
        expect(() => log(value)).not.toThrow();
      },
    );

    expect(printed.length).toBe(10);
    expect(valuesOf(printed[0])).toEqual([0]);
    expect(valuesOf(printed[1])).toEqual(['']);
    expect(valuesOf(printed[2])).toEqual([false]);
    expect(valuesOf(printed[4])).toEqual([symbol]);
    expect(valuesOf(printed[5])).toEqual([fn]);
    expect(valuesOf(printed[6])).toEqual([error]);
    expect(valuesOf(printed[8])).toEqual([noProto]);
  });

  test('colored text, for messages made of text and numbers', () => {
    const printed = setup('app');
    const log = debug('app');

    log(log.color('red', 'failed'), 'for order', 12);

    expect(printed[0][0]).toBe('%c[app]%c %s');
    expect(printed[0].slice(3)).toEqual([
      '%cfailed%c%s',
      'color: red',
      '',
      'for order%s',
      '12%s',
      '',
    ]);
  });

  test('colored text next to an object is printed without the color formatting of the other values', () => {
    const printed = setup('app');
    const log = debug('app');
    const colored = log.color('red', 'failed');
    const value = { id: 12 };

    log(colored, value);

    expect(valuesOf(printed[0])).toEqual([colored, value]);
    // the colored piece still reads as its text
    expect(String(colored)).toBe('failed');
  });

  test('color() joins its pieces of text', () => {
    setup('app');
    const log = debug('app');

    expect(String(log.color('blue', 'a', 'b', 'c'))).toBe('a b c');
    expect(log.color('blue', 'a', 'b')[0]).toBe('%ca b%c%s');
    expect(log.color('blue', 'a', 'b')[1]).toBe('color: blue');
  });

  test('the same channel name gives the same logger', () => {
    setup('*');

    expect(debug('app')).toBe(debug('app'));
    expect(debug('app:orders')).toBe(debug('app').extend('orders'));
    expect(debug('app').extend('orders').extend('save')).toBe(
      debug('app:orders:save'),
    );
    expect(debug('app')).not.toBe(debug('app:orders'));
  });

  test('channel names: extend adds a part', () => {
    setup('*');
    const log = debug('app');

    expect(log.channel).toBe('app');
    expect(log.extend('orders').channel).toBe('app:orders');
    expect(log.extend('orders').extend('save').channel).toBe('app:orders:save');
    expect(log.extend('orders:save').channel).toBe('app:orders:save');
  });

  test('each logger prints under its own channel', () => {
    const printed = setup('*');
    const log = debug('app');
    const logSave = log.extend('orders').extend('save');

    log('one');
    logSave('two');

    expect(printed[0][0]).toBe('%c[app]%c %s');
    expect(printed[1][0]).toBe('%c[app:orders:save]%c %s');
  });

  test('logger.enabled follows the pattern, also when the pattern changes', () => {
    setup('app:*');
    const log = debug('app');
    const logOrders = debug('app:orders');

    expect(log.enabled).toBe(false);
    expect(logOrders.enabled).toBe(true);

    debug.enable = 'app';
    expect(log.enabled).toBe(true);
    expect(logOrders.enabled).toBe(false);

    debug.enable = '';
    expect(log.enabled).toBe(false);
    expect(logOrders.enabled).toBe(false);

    debug.enable = '*';
    expect(log.enabled).toBe(true);
    expect(logOrders.enabled).toBe(true);
  });

  test('a pattern change applies to loggers that already exist', () => {
    const printed = setup('');
    const log = debug('app');

    log('one');
    expect(printed.length).toBe(0);

    debug.enable = 'app';
    log('two');
    expect(printed.map(valuesOf)).toEqual([['two']]);

    debug.enable = '*,-app';
    log('three');
    expect(printed.length).toBe(1);
  });

  test('logger.enabled can be set, and wins over the pattern', () => {
    const printed = setup('');
    const log = debug('app');
    const other = debug('other');

    log.enabled = true;
    log('one');
    other('not printed');
    expect(printed.map(valuesOf)).toEqual([['one']]);

    debug.enable = '*';
    log.enabled = false;
    log('two');
    other('three');
    expect(printed.map(valuesOf)).toEqual([['one'], ['three']]);

    // still off after the pattern changes again
    debug.enable = 'app';
    expect(log.enabled).toBe(false);
  });

  test('logger.enabled set back to undefined follows the pattern again', () => {
    const printed = setup('');
    const log = debug('app');

    log.enabled = true;
    expect(log.enabled).toBe(true);

    log.enabled = undefined;
    // reading it always gives a boolean
    expect(log.enabled).toBe(false);
    log('one');
    expect(printed.length).toBe(0);

    debug.enable = 'app';
    expect(log.enabled).toBe(true);

    log.enabled = false;
    log.enabled = undefined;
    expect(log.enabled).toBe(true);
    log('two');
    expect(printed.map(valuesOf)).toEqual([['two']]);
  });

  test('debug.enable reads back what was set, and starts as undefined', () => {
    debug.destroyAll();

    debug.enable = undefined;
    expect(debug.enable).toBe(undefined);

    debug.enable = 'app:*';
    expect(debug.enable).toBe('app:*');

    debug.enable = '';
    expect(debug.enable).toBe('');

    debug.enable = undefined;
    expect(debug.enable).toBe(undefined);
    expect(debug('app:orders').enabled).toBe(false);
  });

  test('logger.logFn replaces the function a logger prints with', () => {
    const printed = setup('*');
    const log = debug('app');
    const other = debug('other');
    const own: any[][] = [];

    log.logFn = (...args: any[]) => {
      own.push(args);
    };
    log('one');
    other('two');

    expect(own.map(valuesOf)).toEqual([['one']]);
    expect(printed.map(valuesOf)).toEqual([['two']]);

    // setting it to undefined goes back to the function it started with
    log.logFn = undefined;
    log('three');
    expect(own.length).toBe(1);
    expect(printed.map(valuesOf)).toEqual([['two'], ['three']]);
  });

  test('a logger starts with the log function of its parent, if that logger exists', () => {
    const printed = setup('*');
    const own: any[][] = [];
    const parent = debug('app:orders');

    parent.logFn = (...args: any[]) => {
      own.push(args);
    };

    const child = parent.extend('save');
    const sameChild = debug('app:orders:save');
    const sibling = debug('app:customers');
    const grandChildWithoutParent = debug('app:orders:items:save');

    child('one');
    sibling('two');
    grandChildWithoutParent('three');

    expect(sameChild).toBe(child);
    expect(own.map(valuesOf)).toEqual([['one']]);
    expect(printed.map(valuesOf)).toEqual([['two'], ['three']]);

    // a later change of the parent does not reach the child
    parent.logFn = undefined;
    child('four');
    expect(own.map(valuesOf)).toEqual([['one'], ['four']]);
  });

  test('debug.logFn is for the loggers created after it is set', () => {
    const printed = setup('*');
    const existing = debug('app');
    const later: any[][] = [];

    debug.logFn = (...args: any[]) => {
      later.push(args);
    };
    const created = debug('other');

    existing('one');
    created('two');

    expect(printed.map(valuesOf)).toEqual([['one']]);
    expect(later.map(valuesOf)).toEqual([['two']]);
  });

  test('the time since the previous message, with debug.diffenable', () => {
    try {
      debug.diffenable = true;
      const printed = setup('*');
      const log = debug('app');
      const other = debug('other');

      log('one');
      // no time before the first message of a channel
      expect(printed.length).toBe(1);

      log('two');
      expect(printed.length).toBe(3);
      expect(printed[1][0]).toBe('%c[app]');
      expect(printed[1][1]).toMatch(/^color: /);
      expect(printed[1][2]).toMatch(/^\+\d+ms:$/);
      expect(valuesOf(printed[2])).toEqual(['two']);

      // the time is kept for each channel
      other('three');
      expect(printed.length).toBe(4);
    } finally {
      (debug as any).diffenable = undefined;
      debug.enable = '';
    }
  });

  test('debug.diffenable is read when debug.enable is set', () => {
    try {
      (debug as any).diffenable = undefined;
      const printed = setup('*');
      const log = debug('app');

      log('one');
      debug.diffenable = true;
      log('two');
      // not applied yet
      expect(printed.length).toBe(2);

      debug.enable = '*';
      log('three');
      expect(printed.length).toBe(4);
      expect(printed[2][2]).toMatch(/^\+\d+ms:$/);

      debug.diffenable = false;
      debug.enable = '*';
      log('four');
      expect(printed.length).toBe(5);

      // the text "true" works as well, like the value kept in localStorage
      debug.diffenable = 'true';
      debug.enable = '*';
      log('five');
      expect(printed.length).toBe(7);
    } finally {
      (debug as any).diffenable = undefined;
      debug.enable = '';
    }
  });

  test('no time is printed for messages that are not printed', () => {
    try {
      debug.diffenable = true;
      const printed = setup('other');
      const log = debug('app');

      log('one');
      log('two');
      expect(printed).toEqual([]);
    } finally {
      (debug as any).diffenable = undefined;
      debug.enable = '';
    }
  });

  test('destroy() forgets a logger: the name gives a new one afterwards', () => {
    const printed = setup('*');
    const log = debug('app');

    log.destroy();

    const again = debug('app');
    expect(again).not.toBe(log);

    // the old one keeps working
    log('one');
    again('two');
    expect(printed.map(valuesOf)).toEqual([['one'], ['two']]);
  });

  test('destroyAll() forgets every logger', () => {
    setup('*');
    const log = debug('app');
    const logOrders = debug('app:orders');

    debug.destroyAll();

    expect(debug('app')).not.toBe(log);
    expect(debug('app:orders')).not.toBe(logOrders);
  });

  test('colors: the same for a channel, taken in turn from debug.colors', () => {
    const colors = debug.colors;
    try {
      debug.colors = ['red', 'green', 'blue'];
      const printed = setup('*');

      debug('one')('x');
      debug('two')('x');
      debug('one')('x');
      debug('three')('x');
      debug('four')('x');

      expect(printed.map((args) => args[1])).toEqual([
        'color: red',
        'color: green',
        'color: red',
        'color: blue',
        'color: red',
      ]);
    } finally {
      debug.colors = colors;
      debug.destroyAll();
    }
  });
});

import { debug } from '@src/utils/debugPackage';
import { test, expect } from '@playwright/test';

type LogIntent = Parameters<Parameters<typeof debug.onLogIntent>[1]>[0];

function setup(pattern: string) {
  debug.destroyAll();
  debug.enable = pattern;

  const printed: any[][] = [];
  debug.logFn = (...args: any[]) => {
    printed.push(args);
  };
  return printed;
}

/** runs fn with console.error replaced, and returns what was sent to it */
function withConsoleError(fn: () => void) {
  const original = console.error;
  const calls: any[][] = [];
  console.error = (...args: any[]) => {
    calls.push(args);
  };
  try {
    fn();
  } finally {
    console.error = original;
  }
  return calls;
}

// the tests of this file share the list of listeners: each one removes its own
export default test.describe.serial('debug - onLogIntent', () => {
  test('the listener gets the channel, the values, the time and the color', () => {
    const printed = setup('*');
    const received: LogIntent[] = [];
    const remove = debug.onLogIntent('app', (event) => received.push(event));

    try {
      const log = debug('app');
      const value = { id: 1 };
      const before = Date.now();
      log('text', 12, value, null, undefined);
      const after = Date.now();

      expect(received.length).toBe(1);
      const event = received[0];

      expect(Object.keys(event).sort()).toEqual([
        'args',
        'channel',
        'color',
        'defaultPrevented',
        'preventDefault',
        'timestamp',
      ]);
      expect(event.defaultPrevented).toBe(false);
      expect(event.channel).toBe('app');
      expect(event.args).toEqual(['text', 12, value, null, undefined]);
      // the values are the ones that were logged, not copies
      expect(event.args[2]).toBe(value);
      expect(event.timestamp).toBeGreaterThanOrEqual(before);
      expect(event.timestamp).toBeLessThanOrEqual(after);
      // the color the channel is printed with
      expect(printed[0][1]).toBe(`color: ${event.color}`);
    } finally {
      remove();
    }
  });

  test('colored text arrives as a value that reads as its text', () => {
    setup('');
    const received: LogIntent[] = [];
    const remove = debug.onLogIntent('app', (event) => received.push(event));

    try {
      const log = debug('app');
      log(log.color('red', 'failed'), 'order', 12);

      expect(received[0].args.map(String).join(' ')).toBe('failed order 12');
    } finally {
      remove();
    }
  });

  test('the listener is called whether the message is printed or not', () => {
    const printed = setup('');
    const received: string[] = [];
    const remove = debug.onLogIntent('*', (event) =>
      received.push(event.channel),
    );

    try {
      const log = debug('app');
      const other = debug('other');

      log('one');
      expect(printed.length).toBe(0);
      expect(received).toEqual(['app']);

      debug.enable = 'other';
      log('two');
      other('three');
      expect(printed.length).toBe(1);
      expect(received).toEqual(['app', 'app', 'other']);

      // a logger turned off by hand still reaches the listener
      other.enabled = false;
      other('four');
      expect(printed.length).toBe(1);
      expect(received).toEqual(['app', 'app', 'other', 'other']);
    } finally {
      remove();
    }
  });

  test('the listener is called before the message is printed', () => {
    const order: string[] = [];
    debug.destroyAll();
    debug.enable = '*';
    debug.logFn = () => {
      order.push('printed');
    };
    const remove = debug.onLogIntent('app', () => {
      order.push('listener');
    });

    try {
      debug('app')('one');
      expect(order).toEqual(['listener', 'printed']);
    } finally {
      remove();
    }
  });

  test('the returned function removes the listener, and only that one', () => {
    setup('');
    const received: string[] = [];
    const removeFirst = debug.onLogIntent('app', () => received.push('first'));
    const removeSecond = debug.onLogIntent('app', () =>
      received.push('second'),
    );

    try {
      const log = debug('app');

      log('one');
      expect(received).toEqual(['first', 'second']);

      removeFirst();
      log('two');
      expect(received).toEqual(['first', 'second', 'second']);

      // removing again is harmless
      removeFirst();
      removeSecond();
      log('three');
      expect(received.length).toBe(3);
    } finally {
      removeFirst();
      removeSecond();
    }
  });

  test('the same function can listen twice', () => {
    setup('');
    let count = 0;
    const listener = () => {
      count++;
    };
    const removeOne = debug.onLogIntent('app', listener);
    const removeOther = debug.onLogIntent('app:*', listener);

    try {
      debug('app')('one');
      debug('app:orders')('two');
      expect(count).toBe(2);
    } finally {
      removeOne();
      removeOther();
    }
  });

  test('the pattern is matched like a token of debug.enable', () => {
    setup('');
    const patterns = [
      '*',
      'app',
      'app:*',
      'app:*:save',
      'app:*:save:*',
      '*:save',
      '*:orders:*',
      'app:**',
      'app:**:save',
      'other',
    ];
    const received: Record<string, string[]> = {};
    const removers = patterns.map((pattern) => {
      received[pattern] = [];
      return debug.onLogIntent(pattern, (event) =>
        received[pattern].push(event.channel),
      );
    });

    try {
      [
        'app',
        'app:orders',
        'app:orders:save',
        'app:orders:autosave',
        'app:save',
        'app:orders:save:done',
        'other',
      ].forEach((channel) => debug(channel)('x'));

      expect(received).toEqual({
        '*': [
          'app',
          'app:orders',
          'app:orders:save',
          'app:orders:autosave',
          'app:save',
          'app:orders:save:done',
          'other',
        ],
        app: ['app'],
        'app:*': [
          'app:orders',
          'app:orders:save',
          'app:orders:autosave',
          'app:save',
          'app:orders:save:done',
        ],
        'app:*:save': ['app:orders:save'],
        'app:*:save:*': ['app:orders:save:done'],
        '*:save': ['app:orders:save', 'app:save'],
        '*:orders:*': [
          'app:orders:save',
          'app:orders:autosave',
          'app:orders:save:done',
        ],
        'app:**': [
          'app',
          'app:orders',
          'app:orders:save',
          'app:orders:autosave',
          'app:save',
          'app:orders:save:done',
        ],
        'app:**:save': ['app:orders:save', 'app:save'],
        other: ['other'],
      });
    } finally {
      removers.forEach((remove) => remove());
    }
  });

  test('the pattern is one token: no lists and no exclusions', () => {
    setup('');
    let count = 0;
    const removers = ['app,other', '-app', '*,-app', ''].map((pattern) =>
      debug.onLogIntent(pattern, () => {
        count++;
      }),
    );

    try {
      debug('app')('one');
      debug('other')('two');
      expect(count).toBe(0);
    } finally {
      removers.forEach((remove) => remove());
    }
  });

  test('an error in a listener does not reach the code that logs', () => {
    const printed = setup('*');
    const error = new Error('boom');
    const received: string[] = [];

    const removeBefore = debug.onLogIntent('app', () =>
      received.push('before'),
    );
    const removeThrowing = debug.onLogIntent('app', () => {
      throw error;
    });
    const removeAfter = debug.onLogIntent('app', () => received.push('after'));

    try {
      const log = debug('app');
      let thrown: unknown;

      const errors = withConsoleError(() => {
        try {
          log('one');
        } catch (e) {
          thrown = e;
        }
      });

      expect(thrown).toBe(undefined);
      // the listeners after the failing one are still called
      expect(received).toEqual(['before', 'after']);
      // and the message is still printed
      expect(printed.length).toBe(1);
      expect(printed[0].slice(3)).toEqual(['one']);

      // the error is reported, with the pattern and the channel
      expect(errors.length).toBe(1);
      expect(errors[0][0]).toContain('onLogIntent("app")');
      expect(errors[0][0]).toContain('"app"');
      expect(errors[0][1]).toBe(error);
    } finally {
      removeBefore();
      removeThrowing();
      removeAfter();
    }
  });

  test('a failing listener keeps being called, and is reported every time', () => {
    setup('');
    let calls = 0;
    const remove = debug.onLogIntent('app:*', () => {
      calls++;
      throw new Error('again');
    });

    try {
      const log = debug('app:orders');
      const errors = withConsoleError(() => {
        expect(() => {
          log('one');
          log('two');
          log('three');
        }).not.toThrow();
      });

      expect(calls).toBe(3);
      expect(errors.length).toBe(3);
      expect(errors[0][0]).toContain('onLogIntent("app:*")');
      expect(errors[0][0]).toContain('"app:orders"');
    } finally {
      remove();
    }
  });

  test('a listener that throws something that is not an Error', () => {
    setup('');
    const remove = debug.onLogIntent('app', () => {
      throw 'just text';
    });

    try {
      const errors = withConsoleError(() => {
        expect(() => debug('app')('one')).not.toThrow();
      });
      expect(errors[0][1]).toBe('just text');
    } finally {
      remove();
    }
  });

  test('a listener can log, on another channel', () => {
    const printed = setup('*');
    const received: string[] = [];
    const removeApp = debug.onLogIntent('app', (event) => {
      received.push(event.channel);
      debug('audit')('saw a message on', event.channel);
    });
    const removeAudit = debug.onLogIntent('audit', (event) =>
      received.push(event.channel),
    );

    try {
      debug('app')('one');
      expect(received).toEqual(['app', 'audit']);
      // the message of the listener is printed first: listeners run before printing
      expect(printed.map((args) => args[0])).toEqual([
        '%c[audit]%c %s',
        '%c[app]%c %s',
      ]);
    } finally {
      removeApp();
      removeAudit();
    }
  });

  test('a listener can remove itself while it is called', () => {
    setup('');
    const received: string[] = [];
    const removeFirst = debug.onLogIntent('app', () => {
      received.push('first');
      removeFirst();
    });
    const removeSecond = debug.onLogIntent('app', () =>
      received.push('second'),
    );

    try {
      const log = debug('app');
      log('one');
      log('two');
      expect(received).toEqual(['first', 'second', 'second']);
    } finally {
      removeFirst();
      removeSecond();
    }
  });

  test('listeners survive destroyAll()', () => {
    setup('');
    let count = 0;
    const remove = debug.onLogIntent('app', () => {
      count++;
    });

    try {
      debug.destroyAll();
      debug('app')('one');
      expect(count).toBe(1);
    } finally {
      remove();
    }
  });

  test('without listeners, logging works as usual', () => {
    const printed = setup('app');

    debug('app')('one');
    debug('other')('two');

    expect(printed.length).toBe(1);
  });

  test('preventDefault() stops the printing, and the listeners after it still get the message', () => {
    const printed = setup('app:*');
    const seen: string[] = [];
    let first: LogIntent | undefined;
    const removeFirst = debug.onLogIntent('app:*', (event) => {
      first = event;
      seen.push(`first: ${event.defaultPrevented}`);
      if (event.args[0] === 'mute me') {
        event.preventDefault();
      }
    });
    const removeSecond = debug.onLogIntent('*', (event) => {
      // the same object for all the listeners
      expect(event).toBe(first);
      seen.push(`second: ${event.defaultPrevented}`);
    });

    try {
      const log = debug('app:orders');
      expect(log('mute me')).toBe(false);
      expect(log('print me')).toBe(true);

      expect(seen).toEqual([
        'first: false',
        'second: true',
        'first: false',
        'second: false',
      ]);
      expect(printed.length).toBe(1);
      expect(printed[0]).toContain('print me');
    } finally {
      removeFirst();
      removeSecond();
    }
  });

  test('preventDefault() counts when the listener throws after it', () => {
    const printed = setup('app');
    const remove = debug.onLogIntent('app', (event) => {
      event.preventDefault();
      throw new Error('after preventDefault');
    });

    try {
      let result: boolean | undefined;
      const errors = withConsoleError(() => {
        result = debug('app')('x');
      });
      expect(result).toBe(false);
      expect(errors.length).toBe(1);
      expect(printed.length).toBe(0);
    } finally {
      remove();
    }
  });

  test('a logger returns true when no listener prevented the message, printed or not', () => {
    setup('app');
    expect(debug('app')('printed, nobody listens')).toBe(true);
    expect(debug('other')('not printed, nobody listens')).toBe(true);

    const remove = debug.onLogIntent('*', () => {});
    try {
      expect(debug('app')('printed, a listener')).toBe(true);
      expect(debug('other')('not printed, a listener')).toBe(true);
    } finally {
      remove();
    }
  });

  test('the patterns for the development warnings', () => {
    setup('');
    const patterns = [
      'IT:*:DevWarning:*',
      'IT:*:DevWarning:LAYOUT001',
      'IT:DebugID=orders:DevWarning:*',
    ];
    const received: Record<string, string[]> = {};
    const removes = patterns.map((pattern) => {
      received[pattern] = [];
      return debug.onLogIntent(pattern, (event) => {
        received[pattern].push(event.channel);
      });
    });

    try {
      [
        'IT:DebugID=orders:DevWarning:LAYOUT001',
        'IT:DebugID=undefined:DevWarning:LAYOUT001',
        'IT:DebugID=undefined:DevWarning:CSS001',
        'IT:DebugID=orders:DataSource:dataParams:TYPE=debug',
      ].forEach((channel) => debug(channel)('x'));

      expect(received).toEqual({
        'IT:*:DevWarning:*': [
          'IT:DebugID=orders:DevWarning:LAYOUT001',
          'IT:DebugID=undefined:DevWarning:LAYOUT001',
          'IT:DebugID=undefined:DevWarning:CSS001',
        ],
        'IT:*:DevWarning:LAYOUT001': [
          'IT:DebugID=orders:DevWarning:LAYOUT001',
          'IT:DebugID=undefined:DevWarning:LAYOUT001',
        ],
        'IT:DebugID=orders:DevWarning:*': [
          'IT:DebugID=orders:DevWarning:LAYOUT001',
        ],
      });
    } finally {
      removes.forEach((remove) => remove());
    }
  });
});

import { debug } from '@src/utils/debugPackage';
import { test, expect } from '@playwright/test';

// These specs run in Node, where there is no window: a small stand-in for
// localStorage and for the "storage" event is put on the global object, which
// is where the debug package looks for them.
//
// The stand-in for addEventListener is installed when this file loads, before
// the first logger is created here, and it keeps its listeners on the global
// object: the debug package adds its listener once for the life of the
// process, whichever spec file creates the first logger.
const globalObject = globalThis as any;

const STORAGE_LISTENERS_KEY = '__debugSpecStorageListeners';
const storageListeners: (() => void)[] = (globalObject[
  STORAGE_LISTENERS_KEY
] ??= []);

if (!globalObject.__debugSpecAddEventListener) {
  globalObject.__debugSpecAddEventListener = true;
  const original = globalObject.addEventListener;

  globalObject.addEventListener = (type: string, listener: () => void) => {
    if (type === 'storage') {
      storageListeners.push(listener);
      return;
    }
    return original?.call(globalObject, type, listener);
  };
}

/** what another tab does when it changes localStorage */
const fireStorageEvent = () => {
  storageListeners.forEach((listener) => listener());
};

function withLocalStorage(
  initial: Record<string, string>,
  fn: (storage: Map<string, string>) => void,
) {
  const descriptor = Object.getOwnPropertyDescriptor(
    globalObject,
    'localStorage',
  );
  const storage = new Map(Object.entries(initial));

  Object.defineProperty(globalObject, 'localStorage', {
    configurable: true,
    value: {
      getItem: (key: string) => (storage.has(key) ? storage.get(key)! : null),
      setItem: (key: string, value: string) => {
        storage.set(key, `${value}`);
      },
      removeItem: (key: string) => {
        storage.delete(key);
      },
    },
  });

  try {
    fn(storage);
  } finally {
    if (descriptor) {
      Object.defineProperty(globalObject, 'localStorage', descriptor);
    } else {
      delete globalObject.localStorage;
    }
    unsetEnable();
    (debug as any).diffenable = undefined;
  }
}

/** back to "not set in code": the pattern comes from localStorage */
const unsetEnable = () => {
  debug.enable = undefined;
};

function capture() {
  const printed: any[][] = [];
  debug.logFn = (...args: any[]) => {
    printed.push(args);
  };
  return printed;
}

const valuesOf = (printedArgs: any[]) => printedArgs.slice(3);

// one worker for these: they share the global stand-ins
export default test.describe.serial('debug - localStorage', () => {
  test('the "debug" key of localStorage turns channels on', () => {
    withLocalStorage({ debug: 'app:*,-app:orders' }, () => {
      debug.destroyAll();
      unsetEnable();
      const printed = capture();

      const app = debug('app');
      const orders = debug('app:orders');
      const customers = debug('app:customers');

      app('one');
      orders('two');
      customers('three');

      expect(app.enabled).toBe(false);
      expect(orders.enabled).toBe(false);
      expect(customers.enabled).toBe(true);
      expect(printed.map(valuesOf)).toEqual([['three']]);
    });
  });

  test('nothing is on when the key is missing', () => {
    withLocalStorage({}, () => {
      debug.destroyAll();
      unsetEnable();
      const printed = capture();
      const log = debug('app');

      log('one');

      expect(log.enabled).toBe(false);
      expect(printed).toEqual([]);
    });
  });

  test('nothing is on, and nothing throws, where there is no localStorage', () => {
    const descriptor = Object.getOwnPropertyDescriptor(
      globalObject,
      'localStorage',
    );
    Object.defineProperty(globalObject, 'localStorage', {
      configurable: true,
      value: undefined,
    });

    try {
      debug.destroyAll();
      unsetEnable();
      const printed = capture();

      expect(() => {
        const log = debug('app');
        log('one');
        expect(log.enabled).toBe(false);
      }).not.toThrow();
      expect(printed).toEqual([]);

      // debug.enable still works there
      debug.enable = 'app';
      debug('app')('two');
      expect(printed.map(valuesOf)).toEqual([['two']]);
    } finally {
      if (descriptor) {
        Object.defineProperty(globalObject, 'localStorage', descriptor);
      } else {
        delete globalObject.localStorage;
      }
      unsetEnable();
    }
  });

  test('nothing is on, and nothing throws, where reading localStorage throws', () => {
    // a sandboxed iframe without allow-same-origin, or storage blocked for
    // the site: the property itself throws a SecurityError
    const descriptor = Object.getOwnPropertyDescriptor(
      globalObject,
      'localStorage',
    );
    Object.defineProperty(globalObject, 'localStorage', {
      configurable: true,
      get() {
        throw new Error(
          "SecurityError: The document is sandboxed and lacks the 'allow-same-origin' flag.",
        );
      },
    });

    try {
      debug.destroyAll();
      unsetEnable();
      const printed = capture();

      expect(() => {
        const log = debug('app');
        log('one');
        expect(log.enabled).toBe(false);
        // what another tab does: the storage is read again
        fireStorageEvent();
      }).not.toThrow();
      expect(printed).toEqual([]);

      debug.enable = 'app';
      debug('app')('two');
      expect(printed.map(valuesOf)).toEqual([['two']]);
    } finally {
      if (descriptor) {
        Object.defineProperty(globalObject, 'localStorage', descriptor);
      } else {
        delete globalObject.localStorage;
      }
      unsetEnable();
    }
  });

  test('debug.enable wins over localStorage, even when it is empty', () => {
    withLocalStorage({ debug: 'app' }, () => {
      debug.destroyAll();
      unsetEnable();
      const printed = capture();
      const app = debug('app');
      const other = debug('other');

      expect(app.enabled).toBe(true);
      expect(other.enabled).toBe(false);

      debug.enable = 'other';
      expect(app.enabled).toBe(false);
      expect(other.enabled).toBe(true);

      debug.enable = '';
      expect(app.enabled).toBe(false);
      expect(other.enabled).toBe(false);

      app('one');
      other('two');
      expect(printed).toEqual([]);

      // unset: localStorage is used again
      unsetEnable();
      expect(app.enabled).toBe(true);
      expect(other.enabled).toBe(false);
    });
  });

  test('a change of the key is picked up when a logger is asked for', () => {
    withLocalStorage({ debug: 'app' }, (storage) => {
      debug.destroyAll();
      unsetEnable();
      const printed = capture();
      const app = debug('app');
      const other = debug('other');

      storage.set('debug', 'other');

      // not picked up yet: nothing has read the key again
      expect(app.enabled).toBe(true);
      expect(other.enabled).toBe(false);

      // asking for a logger, new or not, reads the key
      debug('third');

      expect(app.enabled).toBe(false);
      expect(other.enabled).toBe(true);

      app('one');
      other('two');
      expect(printed.map(valuesOf)).toEqual([['two']]);
    });
  });

  test('a change made in another tab is picked up from the "storage" event', () => {
    withLocalStorage({ debug: 'app' }, (storage) => {
      debug.destroyAll();
      unsetEnable();
      const printed = capture();
      const app = debug('app');
      const other = debug('other');

      expect(storageListeners.length).toBe(1);

      storage.set('debug', 'other');
      fireStorageEvent();

      expect(app.enabled).toBe(false);
      expect(other.enabled).toBe(true);

      storage.delete('debug');
      fireStorageEvent();

      expect(app.enabled).toBe(false);
      expect(other.enabled).toBe(false);

      app('one');
      other('two');
      expect(printed).toEqual([]);
    });
  });

  test('the "storage" event does not override debug.enable', () => {
    withLocalStorage({ debug: 'app' }, (storage) => {
      debug.destroyAll();
      debug.enable = 'other';
      const app = debug('app');
      const other = debug('other');

      storage.set('debug', 'app');
      fireStorageEvent();

      expect(app.enabled).toBe(false);
      expect(other.enabled).toBe(true);
    });
  });

  test('one "storage" listener, however many loggers are created', () => {
    withLocalStorage({}, () => {
      debug.destroyAll();
      unsetEnable();

      for (let i = 0; i < 50; i++) {
        debug(`app:${i}`);
        debug('app');
        debug('app').extend(`child${i}`);
      }
      debug.destroyAll();
      debug('again');

      expect(storageListeners.length).toBe(1);
    });
  });

  test('the "diffdebug" key prints the time since the previous message', () => {
    withLocalStorage({ debug: 'app', diffdebug: 'true' }, () => {
      debug.destroyAll();
      unsetEnable();
      const printed = capture();
      const log = debug('app');

      log('one');
      log('two');

      expect(printed.length).toBe(3);
      expect(printed[1][0]).toBe('%c[app]');
      expect(printed[1][2]).toMatch(/^\+\d+ms:$/);
      expect(valuesOf(printed[2])).toEqual(['two']);
    });
  });

  test('"diffdebug" is on only for the text "true"', () => {
    ['false', '1', 'yes', ''].forEach((value) => {
      withLocalStorage({ debug: 'app', diffdebug: value }, () => {
        debug.destroyAll();
        unsetEnable();
        const printed = capture();
        const log = debug('app');

        log('one');
        log('two');

        expect(printed.length, `diffdebug="${value}"`).toBe(2);
      });
    });
  });

  test('debug.diffenable wins over the "diffdebug" key', () => {
    withLocalStorage({ debug: 'app', diffdebug: 'true' }, () => {
      debug.destroyAll();
      unsetEnable();
      debug.diffenable = false;
      const printed = capture();
      const log = debug('app');

      log('one');
      log('two');

      expect(printed.length).toBe(2);
    });
  });

  test('a change of the "diffdebug" key is picked up from the "storage" event', () => {
    withLocalStorage({ debug: 'app' }, (storage) => {
      debug.destroyAll();
      unsetEnable();
      const printed = capture();
      const log = debug('app');

      log('one');
      log('two');
      expect(printed.length).toBe(2);

      storage.set('diffdebug', 'true');
      fireStorageEvent();

      log('three');
      expect(printed.length).toBe(4);
      expect(printed[2][2]).toMatch(/^\+\d+ms:$/);
    });
  });
});

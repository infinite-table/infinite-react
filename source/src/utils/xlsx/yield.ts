// Cooperative yielding for long export loops. DOM-free, so the CSV and xlsx
// writers can run in a page, a worker or Node.

type SchedulerWithYield = { yield?: () => Promise<void> };

const CHECK_EVERY = 64;
const BUDGET_MS = 12;

function now(): number {
  return typeof performance !== 'undefined' && performance.now
    ? performance.now()
    : Date.now();
}

/**
 * Gives the event loop a turn. `scheduler.yield()` where it exists, else a
 * MessageChannel message, else `setImmediate`. Never `setTimeout`, which
 * hidden tabs throttle to once a second or less.
 */
export function yieldToEventLoop(taskHop = false): Promise<void> {
  const scheduler = (globalThis as { scheduler?: SchedulerWithYield })
    .scheduler;
  if (!taskHop && scheduler && typeof scheduler.yield === 'function') {
    return scheduler.yield();
  }
  if (typeof MessageChannel !== 'undefined') {
    return new Promise<void>((resolve) => {
      const channel = new MessageChannel();
      channel.port1.onmessage = () => {
        channel.port1.close();
        resolve();
      };
      channel.port2.postMessage(null);
    });
  }
  // Node: setImmediate (read from globalThis, since browser typings lack it)
  const setImmediateFn = (
    globalThis as { setImmediate?: (fn: () => void) => void }
  ).setImmediate;
  if (typeof setImmediateFn === 'function') {
    return new Promise<void>((resolve) => setImmediateFn(resolve));
  }
  return Promise.resolve();
}

export type Yielder = {
  /**
   * Call once per unit of work (a row). Every 64 calls it looks at the
   * clock; after about 12 ms of work it returns a promise that resolves once
   * the event loop had a turn (and rejects with `signal.reason` if the signal
   * was aborted meanwhile). Otherwise it returns undefined, so the caller only
   * awaits when it has to.
   */
  tick(): Promise<void> | undefined;
  /**
   * Throws `signal.reason` when the signal is aborted.
   */
  check(): void;
};

// scheduler.yield() continuations run before other queued tasks, which can
// hold back a framework's scheduled render (a progress bar) for the whole
// export: at least this often, the yield is an ordinary task hop instead
const TASK_HOP_EVERY_MS = 100;

export function createYielder(signal?: AbortSignal): Yielder {
  let calls = 0;
  let start = now();
  let lastTaskHop = start;

  const check = () => {
    if (signal && signal.aborted) {
      throw signal.reason;
    }
  };
  const afterYield = () => {
    start = now();
    check();
  };

  return {
    tick() {
      if (++calls < CHECK_EVERY) {
        return undefined;
      }
      calls = 0;
      const t = now();
      if (t - start < BUDGET_MS) {
        return undefined;
      }
      const taskHop = t - lastTaskHop >= TASK_HOP_EVERY_MS;
      if (taskHop) {
        lastTaskHop = t;
      }
      return yieldToEventLoop(taskHop).then(afterYield);
    },
    check,
  };
}

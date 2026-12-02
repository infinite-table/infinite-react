import { createYielder, yieldToEventLoop } from './yield';

function busy(ms: number) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    // spin
  }
}

describe('yielder', () => {
  test('returns undefined until 64 calls and 12 ms of work', async () => {
    const yielder = createYielder();
    // the clock is only read on every 64th call
    for (let i = 0; i < 63; i++) {
      expect(yielder.tick()).toBeUndefined();
    }
    busy(15);
    let promise: Promise<void> | undefined;
    for (let i = 0; i < 64 && !promise; i++) {
      promise = yielder.tick();
    }
    expect(promise).toBeInstanceOf(Promise);
    await promise;
    // the count restarts after a yield
    for (let i = 0; i < 63; i++) {
      expect(yielder.tick()).toBeUndefined();
    }
  });

  test('check throws the abort reason; a yield rejects with it', async () => {
    const controller = new AbortController();
    const yielder = createYielder(controller.signal);
    expect(() => yielder.check()).not.toThrow();
    const reason = new Error('stop');
    busy(15);
    let promise: Promise<void> | undefined;
    for (let i = 0; i < 64 && !promise; i++) {
      promise = yielder.tick();
    }
    controller.abort(reason);
    await expect(promise).rejects.toBe(reason);
    expect(() => yielder.check()).toThrow(reason);
  });

  test('yields to a macrotask, not setTimeout', async () => {
    const spy = jest.spyOn(globalThis, 'setTimeout');
    let macrotaskRan = false;
    setImmediate(() => {
      macrotaskRan = true;
    });
    await yieldToEventLoop();
    await yieldToEventLoop();
    expect(macrotaskRan).toBe(true);
    expect(spy).not.toHaveBeenCalled();
    spy.mockRestore();
  });
});

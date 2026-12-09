import type {
  SubscriptionCallbackOnChangeFn,
  SubscriptionCallback,
} from '../types/SubscriptionCallback';

export function buildSubscriptionCallback<T>(
  withRaf = false,
): SubscriptionCallback<T> {
  let lastCallValue: T | null = null;
  let fns: SubscriptionCallbackOnChangeFn<T>[] = [];

  let rafId: number | null = null;

  const updater = (items: T, callback?: (results: any[]) => void) => {
    const results: any[] = [];
    if (withRaf) {
      if (rafId != null) {
        cancelAnimationFrame(rafId);
        rafId = null;
      }
      requestAnimationFrame(() => {
        lastCallValue = items;
        rafId = null;

        // change happens here
        // (on the listeners of this moment: one of them can remove itself,
        // or another one, while it is called - that replaces `fns`)
        const listeners = fns;
        for (let i = 0, len = listeners.length; i < len; i++) {
          results.push(listeners[i](items));
        }
        callback?.(results);
      });
    } else {
      lastCallValue = items;

      // change happens here
      // (on the listeners of this moment: one of them can remove itself,
      // or another one, while it is called - that replaces `fns`)
      const listeners = fns;
      for (let i = 0, len = listeners.length; i < len; i++) {
        results.push(listeners[i](items));
      }
      callback?.(results);
    }
  };

  updater.get = () => lastCallValue;

  // this attaches a new listener to changes
  updater.onChange = (fn: SubscriptionCallbackOnChangeFn<T>) => {
    // a new array, so a round of calls in progress is not affected
    fns = [...fns, fn];
    return () => {
      fns = fns.filter((f) => f !== fn);
    };
  };

  updater.destroy = () => {
    updater(null as any as T);
    fns = [];
  };

  updater.getListenersCount = () => fns.length;

  return updater;
}

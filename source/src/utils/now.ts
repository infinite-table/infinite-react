/**
 * Milliseconds, for timings and for marking when the state changed: not a
 * date, only differences and equality mean something.
 *
 * Not `Date.now()`: the grid reads the time while it renders, and Next.js
 * stops the build when a client component reads `Date.now()` while it is
 * prerendered (with `cacheComponents`, which new Next.js apps turn on). Next.js
 * suggests `performance.now()` for timings.
 */
export function now(): number {
  return typeof performance !== 'undefined' ? performance.now() : Date.now();
}

/**
 * The time since the epoch, the number `Date.now()` returns, for timestamps
 * that people read - see `now()` for why not `Date.now()` itself.
 */
export function epochNow(): number {
  return typeof performance !== 'undefined' && performance.timeOrigin
    ? Math.round(performance.timeOrigin + performance.now())
    : Date.now();
}

export {};

declare global {
  /**
   * Our own tests and examples: debug hooks on globalThis, StrictMode around
   * the grid, extra attributes. False in every published build.
   */
  var __DEV__: boolean;
  /**
   * Checks for the people who use the library, while they develop: console
   * warnings about likely mistakes. True in the development build of the
   * React and Vue packages, `ngDevMode` in the Angular package, and wherever
   * `__DEV__` is true.
   *
   * What it guards must not be in a production bundle and must not change
   * what is rendered: the server may run the production build while the
   * browser runs the development one. So:
   * - use it directly, `if (__DEV_CHECKS__ && ...) { ... }`, never through a
   *   constant or a function: bundlers only remove it like that;
   * - only write to the console (once per mistake), with a bounded amount of
   *   work;
   * - no other elements, attributes, components or hooks.
   *
   * Add a piece of each new message to build/dev-only-strings.cjs.
   */
  var __DEV_CHECKS__: boolean;
  var __VERSION__: string;
  var __VERSION_TIMESTAMP__: number;
}

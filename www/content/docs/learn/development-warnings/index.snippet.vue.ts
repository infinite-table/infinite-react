// Code shown on the Vue version of index.page.md (Development Warnings): the
// sibling of index.snippet.tsx, with the same `#region` names. Type-checked
// with vue-tsc against the current source.

declare const myLogger: { warn: (message: string) => void };

//#region mute-a-warning
import { debug } from '@infinite-table/infinite-vue';

// keep LAYOUT001 out of the console, for all the grids
debug.onLogIntent('IT:*:DevWarning:LAYOUT001', (intent) => {
  intent.preventDefault();
});
//#endregion

export function sendElsewhere() {
  //#region send-the-warnings-elsewhere
  // all the warnings go to your logger, and none to the console
  const stopListening = debug.onLogIntent('IT:*:DevWarning:*', (intent) => {
    intent.preventDefault();
    myLogger.warn(intent.args[0]);
  });
  //#endregion

  //#region collect-the-warnings-in-a-test
  const warnings: string[] = [];
  debug.onLogIntent('IT:*:DevWarning:*', (intent) => {
    warnings.push(intent.args[0]);
  });

  // render the grid, then
  // expect(warnings).toEqual([]);
  //#endregion

  return { stopListening, warnings };
}

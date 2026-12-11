// Code shown on the Vue version of the "Licensing" page: the sibling of
// licensing.snippet.tsx, with the same `#region` names. Type-checked with
// vue-tsc against the current source.

declare global {
  // what Vite adds to `import.meta`
  interface ImportMeta {
    readonly env: Record<string, string | undefined>;
  }
}

//#region license-key
// main.ts, where the app starts: the key of every grid
import { InfiniteTable } from '@infinite-table/infinite-vue';

// from .env (VITE_INFINITE_LICENSE_KEY=...), not from the code
InfiniteTable.licenseKey = import.meta.env.VITE_INFINITE_LICENSE_KEY;
//#endregion

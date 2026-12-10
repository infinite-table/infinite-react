// Snippets shown on licensing.page.md, one `#region` per code block.
// Type-checked against the library source (`npm run tsc:content`).

declare global {
  // what Vite adds to `import.meta`
  interface ImportMeta {
    readonly env: Record<string, string | undefined>;
  }
}

//#region license-key
// main.tsx, where the app starts: the key of every grid
import { InfiniteTable } from '@infinite-table/infinite-react';

// from .env (VITE_INFINITE_LICENSE_KEY=...), not from the code.
// In Next.js: process.env.NEXT_PUBLIC_INFINITE_LICENSE_KEY
InfiniteTable.licenseKey = import.meta.env.VITE_INFINITE_LICENSE_KEY;
//#endregion

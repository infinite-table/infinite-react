// The Next.js snippet shown on excel-export.page.md (React only). In its own
// file because 'use client' must come first in a module. Type-checked against
// the library source (`npm run tsc:content`).

//#region use-client
'use client';

// a Client Component: the grid and the export functions run in the browser
import {
  DataSource,
  InfiniteTable,
  exportToExcel,
} from '@infinite-table/infinite-react';
//#endregion

export { DataSource, InfiniteTable, exportToExcel };

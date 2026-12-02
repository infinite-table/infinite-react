// Snippets shown on export-functions.page.md, one `#region` per code block.
// Type-checked against the library source (`npm run tsc:content`). Every
// region is the same code in React, Vue and Angular (the fences are marked
// `neutral` in the page).
import {
  exportToCsv,
  exportToExcel,
  getExportData,
  type CsvExportOptions,
  type CsvFormatOptions,
  type ExcelExportOptions,
  type ExcelSheet,
  type ExportData,
  type ExportFileOptions,
  type ExportOptions,
  type InfiniteTableApi,
} from '@infinite-table/infinite-react';

//#region export-to-excel
type ExportToExcel = {
  // the grid, as it is: downloads the file unless `download: false`
  <T>(api: InfiniteTableApi<T>, options?: ExcelExportOptions<T>): Promise<Blob>;
  // sheets you build yourself: no grid needed
  (input: { sheets: ExcelSheet[] }, options?: ExportFileOptions): Promise<Blob>;
};
//#endregion

//#region export-to-csv
type ExportToCsv = {
  <T>(api: InfiniteTableApi<T>, options?: CsvExportOptions<T>): Promise<Blob>;
  (
    input: { sheet: ExcelSheet },
    options?: ExportFileOptions & CsvFormatOptions,
  ): Promise<Blob>;
};
//#endregion

//#region get-export-data
type GetExportData = <T>(
  api: InfiniteTableApi<T>,
  options?: ExportOptions<T>,
) => ExportData;
//#endregion

// the types above describe the real functions
export const checks: [ExportToExcel, ExportToCsv, GetExportData] = [
  exportToExcel,
  exportToCsv,
  getExportData,
];

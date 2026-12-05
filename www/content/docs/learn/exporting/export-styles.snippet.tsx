// Snippets shown on export-styles.page.md (and the export reference page),
// one `#region` per code block. Type-checked against the library source.
// Every region is the same code in React, Vue and Angular: the fences are
// marked `neutral` in the page.

import {
  exportToExcel,
  type InfiniteTableApi,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

type Developer = {
  id: number;
  firstName: string;
  salary: number;
  notes: string;
};

declare const api: InfiniteTableApi<Developer>;
declare const recentlyChanged: Set<number>;

export function cellStyle() {
  //#region cell-style
  exportToExcel(api, {
    cell: ({ cell, column, rawValue }) => {
      if (column.id === 'salary' && typeof rawValue === 'number' && rawValue < 0) {
        // spread the default style: bold on a group row, the grid's
        // styles with styles: true
        return { ...cell, style: { ...cell.style, color: '#c00000' } };
      }
      if (column.id === 'notes') {
        // no style at all - not even the bold of a group row
        return { ...cell, style: null };
      }
      // the default cell
      return undefined;
    },
  });
  //#endregion
}

export function headerStyle() {
  //#region header-style
  exportToExcel(api, {
    header: ({ cell, column }) =>
      column?.id === 'salary'
        ? {
            ...cell,
            // replaces the default look: bold and the fill are set again
            style: {
              fontWeight: 'bold',
              color: '#ffffff',
              backgroundColor: '#0b6e4f',
            },
          }
        : undefined,
  });
  //#endregion
}

export function stylesOption() {
  //#region styles-option
  // rowStyle, cellStyle, column and header styles, alignment
  exportToExcel(api, { styles: true });
  //#endregion
}

export function inExportParam() {
  //#region in-export
  const columns: InfiniteTablePropColumns<Developer> = {
    salary: {
      field: 'salary',
      type: 'number',
      style: ({ value, rowInfo, inExport }) => {
        // a value that just changed flashes on screen, not in the file
        if (!inExport && recentlyChanged.has(rowInfo.id)) {
          return { backgroundColor: '#fff3b0' };
        }
        // negative salaries are red on screen and in the file
        return value < 0 ? { color: '#c00000' } : undefined;
      },
    },
  };
  //#endregion
  return columns;
}

export function themeOption() {
  //#region theme-option
  // the theme's fills, colours and borders instead of the default look
  exportToExcel(api, { theme: true });

  // and the grid's own styles on top
  exportToExcel(api, { theme: true, styles: true });
  //#endregion
}

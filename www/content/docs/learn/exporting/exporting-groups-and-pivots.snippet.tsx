// Snippets shown on exporting-groups-and-pivots.page.md (and the export
// reference page), one `#region` per code block. Type-checked against the
// library source. Every region is the same code in React, Vue and Angular:
// the fences are marked `neutral` in the page.

import {
  exportToExcel,
  type DataSourcePropAggregationReducers,
  type InfiniteTableApi,
} from '@infinite-table/infinite-react';

type Developer = {
  id: number;
  firstName: string;
  stack: string;
  preferredLanguage: string;
  age: number;
  salary: number;
  bonus: number;
};

declare const api: InfiniteTableApi<Developer>;

export function outlineFunction() {
  //#region outline-function
  // the top groups open, every group inside them closed
  exportToExcel(api, {
    outline: (row) =>
      row.isGroupRow && row.groupNesting > 1 ? 'collapsed' : 'expanded',
  });
  //#endregion
}

export function outlineFalse() {
  //#region outline-false
  // group rows as plain rows: no outline levels, no formulas,
  // no Grand Total row
  exportToExcel(api, { outline: false });

  // no group rows at all: a flat sheet, with Excel's filter buttons
  exportToExcel(api, { rows: (rowInfo) => !rowInfo.isGroupRow });
  //#endregion
}

export function reducerNames() {
  //#region reducer-names
  const reducers: DataSourcePropAggregationReducers<Developer> = {
    // the values tell: a sum
    salary: {
      field: 'salary',
      initialValue: 0,
      reducer: (sum: number, value: number) => sum + value,
    },
    // where an average and a sum give the same values (groups of one row),
    // the key decides, when it is the name of a function. The name is a
    // label for your UI and isn't read
    avg: {
      field: 'age',
      name: 'Average age',
      initialValue: 0,
      reducer: (sum: number, value: number) => sum + value,
      done: (sum: number, items: Developer[]) =>
        items.length ? sum / items.length : 0,
    },
  };
  //#endregion
  return reducers;
}

export function aggregationsOption() {
  //#region aggregations-option
  exportToExcel(api, {
    // by reducer key
    aggregations: {
      // checked against the grid's values, then written as SUBTOTAL(9, …)
      salary: 'sum',
      // the grid's values, as fixed numbers, with no warning
      bonus: false,
    },
  });
  //#endregion
}

export function subtotalCell() {
  //#region subtotal-cell
  exportToExcel(api, {
    cell: ({ cell, column, isGroupRow, isGrandTotal }) =>
      column.id === 'age' && (isGroupRow || isGrandTotal)
        ? // a SUBTOTAL cell: the format applies, the formula stays
          { ...cell, numberFormat: '0.0' }
        : undefined,
  });
  //#endregion
}

export function grandTotalOptions() {
  //#region grand-total
  // no Grand Total row
  exportToExcel(api, { grandTotal: false });

  // another label
  exportToExcel(api, { labels: { grandTotal: 'All developers' } });
  //#endregion
}

export function ungroupedGrandTotal() {
  //#region ungrouped-grand-total
  // the DataSource has aggregationReducers with a `salary` reducer, and no
  // groupBy: name the Excel function to get a Grand Total row
  exportToExcel(api, { aggregations: { salary: 'sum' } });
  //#endregion
}

export function pivotLabels() {
  //#region pivot-labels
  exportToExcel(api, {
    labels: {
      // the header of the group column of a pivoted grid
      rowLabels: 'Stack / Language',
      grandTotal: 'All developers',
    },
  });
  //#endregion
}

export function pivotTable() {
  //#region pivot-table
  // the pivot as an Excel PivotTable, with its rows on a second sheet
  exportToExcel(api, { pivotTable: true });
  //#endregion
}

export function pivotTableOptions() {
  //#region pivot-table-options
  exportToExcel(api, {
    pivotTable: true,
    // the sheet with the PivotTable
    sheetName: 'Salaries',
    labels: {
      // the sheet with the rows
      dataSheet: 'Developers',
      // the captions of the table
      rowLabels: 'Stack / Language',
      columnLabels: 'Can design',
      grandTotal: 'All developers',
    },
    // by reducer key
    aggregations: {
      // the function to check against the grid's values
      salary: 'sum',
      // not a value field of the table
      bonus: false,
    },
  });
  //#endregion
}

export function pivotTableWarnings() {
  //#region pivot-table-warnings
  exportToExcel(api, {
    pivotTable: true,
    onWarnings: (warnings) => {
      for (const warning of warnings) {
        if (warning.code === 'pivot-fallback') {
          // no PivotTable in the file: the pivot is there as fixed cells
        }
        if (warning.code === 'pivot-reducer-dropped') {
          // the reducers that aren't value fields of the table
          console.log(warning.reducerKeys);
        }
      }
    },
  });
  //#endregion
}

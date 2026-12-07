import {
  getColumnValueFormatFn,
  resolveColumnValueFormat,
} from './columnValueFormat';
import { getFormattedValueContextForCell } from '../components/InfiniteTableRow/columnRendering';
import { getColumnsWhenGrouping } from './getColumnsWhenGrouping';
import { getComputedColumns } from './getComputedColumns';

type Row = { id: number; amount: number; day: string; country: string };

const usd = {
  number: { style: 'currency', currency: 'USD' },
  locale: 'en-US',
} as const;
const percent = { number: { style: 'percent' }, locale: 'en-US' } as const;
const fn = ({ value }: any) => `fn:${value}`;
const otherFn = ({ value }: any) => `other:${value}`;

let warn: jest.SpyInstance;
beforeEach(() => {
  warn = jest.spyOn(console, 'warn').mockImplementation(() => {});
});
afterEach(() => {
  warn.mockRestore();
});

describe('resolveColumnValueFormat', () => {
  it('takes the format of the column: valueFormat, then valueFormatter', () => {
    expect(resolveColumnValueFormat({ valueFormat: usd }, {}, 'a')).toBe(usd);
    expect(resolveColumnValueFormat({ valueFormat: fn }, {}, 'a')).toBe(fn);
    expect(resolveColumnValueFormat({ valueFormatter: fn }, {}, 'a')).toBe(fn);
  });

  it('takes the format of the column type when the column has none', () => {
    expect(resolveColumnValueFormat({}, { valueFormat: usd }, 'a')).toBe(usd);
    expect(resolveColumnValueFormat({}, { valueFormatter: fn }, 'a')).toBe(fn);
    expect(resolveColumnValueFormat({}, {}, 'a')).toBe(undefined);
  });

  it('prefers the column, whichever of the two props each level uses', () => {
    expect(
      resolveColumnValueFormat(
        { valueFormatter: fn },
        { valueFormat: usd },
        'a',
      ),
    ).toBe(fn);
    expect(
      resolveColumnValueFormat(
        { valueFormat: percent },
        { valueFormatter: fn },
        'a',
      ),
    ).toBe(percent);
  });

  it('lets a column opt out of the format of its type with undefined', () => {
    expect(
      resolveColumnValueFormat(
        { valueFormat: undefined },
        { valueFormat: usd },
        'a',
      ),
    ).toBe(undefined);
    expect(
      resolveColumnValueFormat(
        { valueFormatter: undefined },
        { valueFormat: usd },
        'a',
      ),
    ).toBe(undefined);
  });

  it('uses valueFormat when a level has both, and says so', () => {
    expect(
      resolveColumnValueFormat(
        { valueFormat: usd, valueFormatter: fn },
        {},
        'both-on-column',
      ),
    ).toBe(usd);
    const messages = warn.mock.calls.map((call) => call[0] as string);
    expect(
      messages.some(
        (m) => m.includes('"both-on-column"') && m.includes('"valueFormat"'),
      ),
    ).toBe(true);

    expect(
      resolveColumnValueFormat(
        {},
        { valueFormat: usd, valueFormatter: fn },
        'both-on-type',
      ),
    ).toBe(usd);
    expect(
      warn.mock.calls.some((call) =>
        (call[0] as string).includes('column type of column "both-on-type"'),
      ),
    ).toBe(true);
  });

  it('warns about the deprecated valueFormatter, not about valueFormat', () => {
    warn.mockClear();
    resolveColumnValueFormat({ valueFormat: fn }, { valueFormat: usd }, 'a');
    expect(warn).not.toHaveBeenCalled();
  });

  it('gives a pivot column the data format of its type, never its function', () => {
    const pivot = { pivotColumn: true } as any;
    expect(resolveColumnValueFormat(pivot, { valueFormat: usd }, 'p')).toBe(
      usd,
    );
    expect(resolveColumnValueFormat(pivot, { valueFormat: fn }, 'p')).toBe(
      undefined,
    );
    expect(resolveColumnValueFormat(pivot, { valueFormatter: fn }, 'p')).toBe(
      undefined,
    );
    // its own function is used
    expect(
      resolveColumnValueFormat({ ...pivot, valueFormat: fn }, {}, 'p'),
    ).toBe(fn);
  });
});

describe('getColumnValueFormatFn', () => {
  const options = { locale: undefined, dataType: 'number' };

  it('is the function form as it is', () => {
    expect(getColumnValueFormatFn(fn, options)).toBe(fn);
  });

  it('is undefined when the column has no format', () => {
    expect(getColumnValueFormatFn(undefined, options)).toBe(undefined);
    expect(getColumnValueFormatFn({} as any, options)).toBe(undefined);
  });

  it('formats the value with the data form', () => {
    const format = getColumnValueFormatFn(usd, options)!;
    expect(format({ value: 1200 } as any)).toBe('$1,200.00');
    expect(format({ value: 'n/a' } as any)).toBe('n/a');
  });

  it('uses the locale of the grid and reads date strings in a date column', () => {
    const number = getColumnValueFormatFn(
      { number: { minimumFractionDigits: 1 } },
      { locale: 'de-DE', dataType: 'number' },
    )!;
    expect(number({ value: 1200.5 } as any)).toBe('1.200,5');

    const date = { date: { dateStyle: 'medium' }, locale: 'en-US' } as const;
    const inDateColumn = getColumnValueFormatFn(date, {
      locale: undefined,
      dataType: 'date',
    })!;
    expect(inDateColumn({ value: '2024-01-05' } as any)).toBe('Jan 5, 2024');
    const inTextColumn = getColumnValueFormatFn(date, {
      locale: undefined,
      dataType: 'string',
    })!;
    expect(inTextColumn({ value: '2024-01-05' } as any)).toBe('2024-01-05');
  });
});

describe('the cells of a pivot column', () => {
  const keys = ['paid'];
  const pivotColumn = (extra: any = {}) =>
    ({
      id: 'total:paid',
      // inherited from the column of the reducer's field
      field: 'amount',
      pivotColumn: true,
      pivotTotalColumn: false,
      pivotGroupKeys: keys,
      pivotAggregator: { id: 'total' },
      ...extra,
    } as any);
  // Italy: 1200 paid, 1225 in all
  const groupRow = {
    isGroupRow: true,
    dataSourceHasGrouping: true,
    groupBy: [{ field: 'country' }],
    value: 'Italy',
    data: { country: 'Italy', amount: 1225 },
    reducerData: { amount: 1225 },
    reducerResults: { total: 1225 },
    pivotValuesMap: {
      get: (k: any[]) =>
        k === keys ? { reducerResults: { total: 1200 } } : undefined,
    },
    indexInAll: 0,
    rowSelected: false,
  } as any;
  const context = {
    getState: () => ({
      groupRenderStrategy: 'single-column',
      keyboardNavigation: 'cell',
      activeRowIndex: null,
    }),
  } as any;

  const valuesFor = (column: any, rowInfo = groupRow) =>
    getFormattedValueContextForCell<Row>({
      column,
      rowInfo,
      columnsMap: new Map(),
      rowDetailState: false,
      context,
    });

  it('have the value of their pivot keys as the raw value, not the row total', () => {
    const { formattedValue, formattedValueContext } = valuesFor(pivotColumn());
    expect(formattedValueContext.rawValue).toBe(1200);
    expect(formattedValueContext.value).toBe(1200);
    expect(formattedValue).toBe(1200);
  });

  it('have that value with no column of the field to inherit from', () => {
    const column = pivotColumn({ field: undefined });
    expect(valuesFor(column).formattedValueContext.rawValue).toBe(1200);
  });

  it('have the result of the row as the raw value in a grand total column', () => {
    const column = pivotColumn({
      id: 'total:total',
      pivotTotalColumn: true,
      pivotGroupKeys: [],
    });
    expect(valuesFor(column).formattedValueContext.rawValue).toBe(1225);
  });

  it('are formatted from that value by a data format', () => {
    const column = pivotColumn({
      valueFormat: usd,
      computedValueFormatFn: getColumnValueFormatFn(usd, {
        locale: undefined,
        dataType: 'number',
      }),
    });
    const { formattedValue, formattedValueContext } = valuesFor(column);
    expect(formattedValue).toBe('$1,200.00');
    expect(formattedValueContext.rawValue).toBe(1200);
  });

  it('give that value to a format function', () => {
    const column = pivotColumn({ valueFormat: fn, computedValueFormatFn: fn });
    const { formattedValue, formattedValueContext } = valuesFor(column);
    expect(formattedValue).toBe('fn:1200');
    expect(formattedValueContext.rawValue).toBe(1200);
  });

  it('are empty on a row that is not a group row', () => {
    const leafRow = { ...groupRow, isGroupRow: false } as any;
    expect(
      valuesFor(pivotColumn(), leafRow).formattedValueContext.rawValue,
    ).toBe(null);
  });
});

describe('a pivot column and the column it inherits from', () => {
  const pivotColumns = (pivotColumn: any = {}) =>
    ({
      'total:Italy': {
        pivotColumn: true,
        pivotTotalColumn: false,
        pivotGroupKeys: ['Italy'],
        pivotAggregator: { id: 'total', field: 'amount' },
        header: 'Italy',
        ...pivotColumn,
      },
    } as any);

  const pivotColumnFor = (
    amount: any,
    own: any = {},
    gridPivotColumn?: any,
  ): any => {
    const { columns } = getColumnsWhenGrouping<Row>({
      columns: { amount: { field: 'amount', ...amount } },
      groupBy: [{ field: 'country' }],
      pivotBy: [{ field: 'day' }],
      selectionMode: false,
      toggleGroupRow: () => {},
      pivotTotalColumnPosition: false,
      pivotGrandTotalColumnPosition: false,
      groupColumn: undefined,
      groupRenderStrategy: 'single-column',
      pivotColumns: pivotColumns(own),
      pivotColumn: gridPivotColumn,
    });
    return columns!['total:Italy'];
  };

  it('takes the data form of the format', () => {
    const column = pivotColumnFor({ valueFormat: usd, defaultWidth: 77 });
    expect(column.valueFormat).toBe(usd);
    expect(column.defaultWidth).toBe(77);
  });

  it("doesn't take a function", () => {
    expect('valueFormat' in pivotColumnFor({ valueFormat: fn })).toBe(false);
    const column = pivotColumnFor({ valueFormatter: fn });
    expect('valueFormatter' in column).toBe(false);
    expect('valueFormat' in column).toBe(false);
  });

  it('prefers its own format, in either prop', () => {
    expect(
      pivotColumnFor({ valueFormat: usd }, { valueFormat: percent }),
    ).toMatchObject({ valueFormat: percent });
    expect(
      pivotColumnFor({ valueFormat: usd }, { valueFormat: otherFn }),
    ).toMatchObject({ valueFormat: otherFn });

    const withFormatter = pivotColumnFor(
      { valueFormat: usd },
      { valueFormatter: otherFn },
    );
    expect(withFormatter.valueFormatter).toBe(otherFn);
    expect('valueFormat' in withFormatter).toBe(false);

    const fromGrid = pivotColumnFor({ valueFormat: usd }, undefined, {
      valueFormat: percent,
    });
    expect(fromGrid.valueFormat).toBe(percent);
  });

  it('drops the inherited format with valueFormat: undefined', () => {
    const column = pivotColumnFor(
      { valueFormat: usd },
      { valueFormat: undefined },
    );
    expect(column.valueFormat).toBe(undefined);
    // the key stays, so the format of a column type isn't taken either
    expect('valueFormat' in column).toBe(true);
    expect(resolveColumnValueFormat(column, { valueFormat: usd }, 'p')).toBe(
      undefined,
    );
  });

  it('inherits nothing with inheritFromColumn: false', () => {
    const column = pivotColumnFor(
      { valueFormat: usd },
      { inheritFromColumn: false },
    );
    expect('valueFormat' in column).toBe(false);
  });
});

describe('the computed column', () => {
  const compute = (
    columns: Record<string, any>,
    extra: Record<string, any> = {},
  ) =>
    getComputedColumns<Row>({
      columns,
      userColumns: columns,
      bodySize: { width: 1000, height: 500 },
      columnMinWidth: 30,
      columnMaxWidth: 5000,
      columnDefaultWidth: 100,
      columnCssEllipsis: true,
      columnHeaderCssEllipsis: true,
      scrollbarWidth: 0,
      resizableColumns: true,
      multiSort: false,
      columnOrder: true,
      columnPinning: {},
      editable: undefined,
      columnDefaultEditable: undefined,
      columnDefaultFilterable: undefined,
      columnDefaultGroupable: undefined,
      columnDefaultSortable: undefined,
      columnDefaultDraggable: undefined,
      columnSizing: {},
      columnTypes: {},
      columnVisibility: {},
      columnVisibilityAssumeVisible: true,
      groupBy: [],
      ...extra,
    } as any).computedColumnsMap;

  it('holds the resolved format and the function that applies it', () => {
    const map = compute(
      {
        amount: { field: 'amount', type: 'money' },
        day: {
          field: 'day',
          type: 'date',
          valueFormat: { date: { dateStyle: 'medium' }, locale: 'en-US' },
        },
        country: { field: 'country', valueFormatter: fn },
        id: { field: 'id', type: 'money', valueFormat: undefined },
      },
      {
        locale: 'de-DE',
        columnTypes: {
          money: { valueFormat: { number: { minimumFractionDigits: 2 } } },
        },
      },
    );

    const amount = map.get('amount')!;
    expect(amount.valueFormat).toEqual({
      number: { minimumFractionDigits: 2 },
    });
    expect(amount.valueFormatter).toBe(undefined);
    // the locale of the grid
    expect(amount.computedValueFormatFn!({ value: 1234.5 } as any)).toBe(
      '1.234,50',
    );

    // a date column reads its strings as dates; the format names its locale
    const day = map.get('day')!;
    expect(day.computedValueFormatFn!({ value: '2024-01-05' } as any)).toBe(
      'Jan 5, 2024',
    );

    // the deprecated prop still works, and the column says so in both props
    const country = map.get('country')!;
    expect(country.valueFormat).toBe(fn);
    expect(country.valueFormatter).toBe(fn);
    expect(country.computedValueFormatFn).toBe(fn);

    // opted out of the format of its type
    const id = map.get('id')!;
    expect(id.valueFormat).toBe(undefined);
    expect(id.computedValueFormatFn).toBe(undefined);
  });

  it('follows the locale of the grid when it changes', () => {
    const columns = {
      amount: {
        field: 'amount',
        valueFormat: { number: { minimumFractionDigits: 1 } },
      },
    };
    const format = (locale: string | undefined) =>
      compute(columns, { locale }).get('amount')!.computedValueFormatFn!({
        value: 1234.5,
      } as any);
    expect(format('en-US')).toBe('1,234.5');
    expect(format('de-DE')).toBe('1.234,5');
  });
});

describe('the cells of a group column', () => {
  const groupBy = [{ field: 'amount' }];
  const groupColumn = { id: 'group-by', groupByForColumn: groupBy } as any;
  const groupRow = {
    isGroupRow: true,
    dataSourceHasGrouping: true,
    groupBy,
    value: 1200,
    data: null,
    indexInAll: 0,
    rowSelected: false,
  } as any;

  const valueFor = (reference: any, locale?: string) =>
    getFormattedValueContextForCell<Row>({
      column: groupColumn,
      rowInfo: groupRow,
      columnsMap: new Map(),
      fieldsToColumn: new Map([['amount', reference]]) as any,
      rowDetailState: false,
      context: {
        getState: () => ({
          groupRenderStrategy: 'single-column',
          keyboardNavigation: 'cell',
          activeRowIndex: null,
          locale,
        }),
      } as any,
    });

  it('follow the data format of the grouped column', () => {
    const { formattedValue, formattedValueContext } = valueFor({
      id: 'amount',
      field: 'amount',
      valueFormat: usd,
      computedDataType: 'number',
    });
    expect(formattedValue).toBe('$1,200.00');
    expect(formattedValueContext.value).toBe('$1,200.00');
    expect(formattedValueContext.rawValue).toBe(1200);
  });

  it('use the locale of the grid for a format with none', () => {
    const reference = {
      id: 'amount',
      field: 'amount',
      valueFormat: { number: { minimumFractionDigits: 1 } },
      computedDataType: 'number',
    };
    expect(valueFor(reference, 'de-DE').formattedValue).toBe('1.200,0');
    expect(valueFor(reference, 'en-US').formattedValue).toBe('1,200.0');
  });

  it("don't run the function of the grouped column", () => {
    // a format function is written for the cells of its own column
    expect(
      valueFor({
        id: 'amount',
        field: 'amount',
        valueFormat: fn,
        computedValueFormatFn: fn,
      }).formattedValue,
    ).toBe(1200);

    // a pivot column bound to the field has a function that reads its pivot
    // value: the label keeps the group value, with the data format
    const pivotFn = () => 'the pivot value';
    expect(
      valueFor({
        id: 'total:x',
        field: 'amount',
        pivotColumn: true,
        computedValueFormatFn: pivotFn,
      }).formattedValue,
    ).toBe(1200);
    expect(
      valueFor({
        id: 'total:x',
        field: 'amount',
        pivotColumn: true,
        valueFormat: usd,
        computedDataType: 'number',
        computedValueFormatFn: pivotFn,
      }).formattedValue,
    ).toBe('$1,200.00');
  });

  it('use their own format when they have one', () => {
    const own = { ...groupColumn, computedValueFormatFn: fn };
    expect(
      getFormattedValueContextForCell<Row>({
        column: own,
        rowInfo: groupRow,
        columnsMap: new Map(),
        fieldsToColumn: new Map([
          ['amount', { id: 'amount', field: 'amount', valueFormat: usd }],
        ]) as any,
        rowDetailState: false,
        context: {
          getState: () => ({ groupRenderStrategy: 'single-column' }),
        } as any,
      }).formattedValue,
    ).toBe('fn:1200');
  });
});

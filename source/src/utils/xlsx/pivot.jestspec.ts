import type { XlsxPivotTable, XlsxSheet } from './types';
import { expectedPivot } from './testing/expectedPivot';
import { child, children } from './testing/readXlsx';
import { writeAndRead } from './testing/writeAndRead';

// in an order that isn't alphabetical, so an app's item order shows
const FIELDS = ['team', 'country', 'year', 'salary', 'age'];
const ROWS: (string | number)[][] = [
  ['Blue', 'USA', 2021, 120, 31],
  ['Red', 'Canada', 2020, 100, 45],
  ['Blue', 'Canada', 2021, 90, 28],
  ['Red', 'USA', 2020, 80, 39],
  ['Green', 'USA', 2021, 70, 52],
  ['Blue', 'USA', 2020, 60, 24],
  ['Red', 'Canada', 2021, 50, 36],
  ['Green', 'Canada', 2020, 40, 41],
];

function dataSheet(name = 'Data'): XlsxSheet {
  return {
    name,
    columns: FIELDS.map((id) => ({ id })),
    headerRows: [FIELDS.map((value) => ({ value }))],
    rows: ROWS.map((values) => ({
      cells: values.map((value) => ({ value })),
    })),
    autoFilter: false,
  };
}

function pivotSheet(pivot: XlsxPivotTable, name = 'Pivot'): XlsxSheet {
  return {
    name,
    columns: [],
    headerRows: [],
    rows: [],
    freeze: { rows: 0, columns: 0 },
    autoFilter: false,
    pivotTable: pivot,
  };
}

async function write(
  fixture: string,
  pivot: XlsxPivotTable,
  names: { pivot?: string; data?: string } = {},
  // false for a file whose items aren't the data's: the apps' checks would
  // compare it with a table that can't be built
  describe = true,
) {
  const result = await writeAndRead(
    fixture,
    [pivotSheet(pivot, names.pivot), dataSheet(names.data)],
    {},
    !describe
      ? undefined
      : (book) => ({
          pivots: [
            expectedPivot(
              pivot,
              book.sheets[0].name,
              book.sheets[1].name,
              FIELDS,
              ROWS,
            ),
          ],
        }),
  );
  const { book } = result;
  return {
    ...result,
    cache: book.xml['xl/pivotCache/pivotCacheDefinition1.xml'],
    table: book.xml['xl/pivotTables/pivotTable1.xml'],
  };
}

const ONE_BY_ONE: XlsxPivotTable = {
  sourceSheet: 1,
  rowFields: [0],
  columnFields: [1],
  dataFields: [{ name: 'Sum of salary', field: 3, function: 'sum' }],
  layout: 'compact',
};

describe('writeXlsx: a native PivotTable', () => {
  test('the parts, their content types and relationships', async () => {
    const { book, problems } = await write('pivot-compact', ONE_BY_ONE);
    expect(problems).toEqual([]);

    const names = book.entries.map((entry) => entry.name);
    expect(names).toEqual(
      expect.arrayContaining([
        'xl/pivotCache/pivotCacheDefinition1.xml',
        'xl/pivotTables/pivotTable1.xml',
        'xl/pivotTables/_rels/pivotTable1.xml.rels',
        'xl/worksheets/_rels/sheet1.xml.rels',
      ]),
    );
    // only the sheet with the table gets a relationships part
    expect(names).not.toContain('xl/worksheets/_rels/sheet2.xml.rels');

    const types = book.parts['[Content_Types].xml'];
    expect(types).toContain(
      '<Override PartName="/xl/pivotCache/pivotCacheDefinition1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.pivotCacheDefinition+xml"/>',
    );
    expect(types).toContain(
      '<Override PartName="/xl/pivotTables/pivotTable1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.pivotTable+xml"/>',
    );

    // workbook → cache, sheet → table, table → cache
    const workbook = book.xml['xl/workbook.xml'];
    const caches = children(child(workbook, 'pivotCaches'), 'pivotCache');
    expect(caches.map((cache) => cache.attrs)).toEqual([
      { cacheId: '1', 'r:id': 'rId5' },
    ]);
    expect(book.parts['xl/_rels/workbook.xml.rels']).toContain(
      '<Relationship Id="rId5" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/pivotCacheDefinition" Target="pivotCache/pivotCacheDefinition1.xml"/>',
    );
    expect(book.parts['xl/worksheets/_rels/sheet1.xml.rels']).toContain(
      'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/pivotTable" Target="../pivotTables/pivotTable1.xml"',
    );
    expect(book.parts['xl/pivotTables/_rels/pivotTable1.xml.rels']).toContain(
      'Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/pivotCacheDefinition" Target="../pivotCache/pivotCacheDefinition1.xml"',
    );
    // pivotCaches comes last in workbook.xml
    const order = workbook.children.map((node) => node.name);
    expect(order[order.length - 1]).toBe('pivotCaches');
  });

  test('the cache has no records, refreshes on load and names every source column', async () => {
    const { cache, book } = await write('pivot-cache', ONE_BY_ONE);
    expect(cache.attrs).toMatchObject({
      saveData: '0',
      refreshOnLoad: '1',
      recordCount: '8',
    });
    expect(cache.attrs['r:id']).toBeUndefined();
    const source = child(child(cache, 'cacheSource'), 'worksheetSource');
    expect(source!.attrs).toEqual({ ref: 'A1:E9', sheet: 'Data' });
    const fields = children(child(cache, 'cacheFields'), 'cacheField');
    expect(child(cache, 'cacheFields')!.attrs.count).toBe('5');
    expect(fields.map((field) => field.attrs.name)).toEqual(FIELDS);
    expect(
      Object.keys(book.parts).some((name) => name.includes('Records')),
    ).toBe(false);
  });

  test('the source reference uses the final sheet name', async () => {
    const { cache, book } = await write('pivot-sheet-names', ONE_BY_ONE, {
      pivot: "O'Neil & <co>",
      data: "O'Neil & <co>",
    });
    expect(book.sheets.map((sheet) => sheet.name)).toEqual([
      "O'Neil & <co>",
      "O'Neil & <co> (2)",
    ]);
    const source = child(child(cache, 'cacheSource'), 'worksheetSource');
    expect(source!.attrs.sheet).toBe("O'Neil & <co> (2)");
  });

  test('compact form, one field on each axis', async () => {
    const { table } = await write('pivot-compact-1x1', ONE_BY_ONE);
    expect(table.attrs).toMatchObject({
      name: 'PivotTable1',
      cacheId: '1',
      dataCaption: 'Values',
      outline: '1',
      outlineData: '1',
    });
    expect(table.attrs.compact).toBeUndefined();
    expect(table.attrs.rowGrandTotals).toBeUndefined();
    expect(table.attrs.colGrandTotals).toBeUndefined();
    expect(table.children.map((node) => node.name)).toEqual([
      'location',
      'pivotFields',
      'rowFields',
      'rowItems',
      'colFields',
      'colItems',
      'dataFields',
      'pivotTableStyleInfo',
    ]);
    expect(child(table, 'location')!.attrs).toEqual({
      ref: 'A3',
      firstHeaderRow: '1',
      firstDataRow: '2',
      firstDataCol: '1',
    });
    const fields = children(child(table, 'pivotFields'), 'pivotField');
    expect(fields.map((field) => field.attrs)).toEqual([
      { axis: 'axisRow', showAll: '0' },
      { axis: 'axisCol', showAll: '0' },
      { showAll: '0' },
      { dataField: '1', showAll: '0' },
      { showAll: '0' },
    ]);
    // placeholder items: the app builds the real ones
    expect(fields.map((field) => field.children.length)).toEqual([
      1, 1, 0, 0, 0,
    ]);
    const items = child(fields[0], 'items')!;
    expect(items.attrs.count).toBe('1');
    expect(children(items, 'item').map((item) => item.attrs)).toEqual([
      { t: 'default' },
    ]);
    expect(
      children(child(table, 'rowFields'), 'field').map((f) => f.attrs.x),
    ).toEqual(['0']);
    expect(
      children(child(table, 'colFields'), 'field').map((f) => f.attrs.x),
    ).toEqual(['1']);
    expect(
      children(child(table, 'dataFields'), 'dataField').map((f) => f.attrs),
    ).toEqual([
      { name: 'Sum of salary', fld: '3', baseField: '0', baseItem: '0' },
    ]);
  });

  test('outline form, two fields on each axis and two data fields', async () => {
    const pivot: XlsxPivotTable = {
      sourceSheet: 1,
      rowFields: [0, 2],
      columnFields: [1],
      dataFields: [
        { name: 'Total salary', field: 3, function: 'sum' },
        { name: 'Average age', field: 4, function: 'average' },
      ],
      layout: 'outline',
    };
    const { table } = await write('pivot-outline-2x1x2', pivot);
    expect(table.attrs).toMatchObject({
      compact: '0',
      compactData: '0',
      outline: '1',
      outlineData: '1',
    });
    expect(child(table, 'location')!.attrs).toEqual({
      ref: 'A3',
      firstHeaderRow: '1',
      // one header row for the column field, one for the data fields
      firstDataRow: '3',
      firstDataCol: '2',
    });
    const fields = children(child(table, 'pivotFields'), 'pivotField');
    expect(fields.map((field) => field.attrs)).toEqual([
      { axis: 'axisRow', compact: '0', showAll: '0' },
      { axis: 'axisCol', compact: '0', showAll: '0' },
      { axis: 'axisRow', compact: '0', showAll: '0' },
      { dataField: '1', compact: '0', showAll: '0' },
      { dataField: '1', compact: '0', showAll: '0' },
    ]);
    expect(
      children(child(table, 'rowFields'), 'field').map((f) => f.attrs.x),
    ).toEqual(['0', '2']);
    // -2 is the "Values" field: the data fields side by side
    expect(
      children(child(table, 'colFields'), 'field').map((f) => f.attrs.x),
    ).toEqual(['1', '-2']);
    const colItems = child(table, 'colItems')!;
    expect(colItems.attrs.count).toBe('2');
    expect(children(colItems, 'i').map((item) => item.attrs)).toEqual([
      { t: 'grand' },
      { t: 'grand', i: '1' },
    ]);
    expect(
      children(child(table, 'dataFields'), 'dataField').map((f) => f.attrs),
    ).toEqual([
      { name: 'Total salary', fld: '3', baseField: '0', baseItem: '0' },
      {
        name: 'Average age',
        fld: '4',
        subtotal: 'average',
        baseField: '0',
        baseItem: '0',
      },
    ]);
  });

  test('two column fields, compact', async () => {
    const pivot: XlsxPivotTable = {
      sourceSheet: 1,
      rowFields: [0],
      columnFields: [1, 2],
      dataFields: [{ name: 'Sum of salary', field: 3, function: 'sum' }],
      layout: 'compact',
    };
    const { table } = await write('pivot-compact-1x2', pivot);
    expect(child(table, 'location')!.attrs.firstDataRow).toBe('3');
    expect(
      children(child(table, 'colFields'), 'field').map((f) => f.attrs.x),
    ).toEqual(['1', '2']);
  });

  test('data fields only on the column axis: one item per data field', async () => {
    const pivot: XlsxPivotTable = {
      sourceSheet: 1,
      rowFields: [0],
      columnFields: [],
      dataFields: [
        { name: 'Sum of salary', field: 3, function: 'sum' },
        { name: 'Count of salary', field: 3, function: 'countNums' },
        { name: 'Max of age', field: 4, function: 'max' },
      ],
      layout: 'compact',
    };
    const { table } = await write('pivot-values-only', pivot);
    expect(
      children(child(table, 'colFields'), 'field').map((f) => f.attrs.x),
    ).toEqual(['-2']);
    const items = children(child(table, 'colItems'), 'i');
    expect(items.map((item) => item.attrs)).toEqual([
      {},
      { i: '1' },
      { i: '2' },
    ]);
    expect(items.map((item) => child(item, 'x')!.attrs)).toEqual([
      {},
      { v: '1' },
      { v: '2' },
    ]);
    // one source column can feed several data fields
    expect(
      children(child(table, 'dataFields'), 'dataField').map(
        (f) => f.attrs.subtotal,
      ),
    ).toEqual([undefined, 'countNums', 'max']);
  });

  test('one data field and no column field: no colFields', async () => {
    const pivot: XlsxPivotTable = {
      sourceSheet: 1,
      rowFields: [0, 1],
      columnFields: [],
      dataFields: [{ name: 'Min of age', field: 4, function: 'min' }],
      layout: 'compact',
    };
    const { table } = await write('pivot-rows-only', pivot);
    expect(child(table, 'colFields')).toBeUndefined();
    const items = children(child(table, 'colItems'), 'i');
    expect(items.map((item) => item.children.length)).toEqual([0]);
    expect(child(table, 'location')!.attrs).toMatchObject({
      firstDataRow: '1',
      firstDataCol: '1',
    });
  });

  test('no row field: the one row has an empty item', async () => {
    const pivot: XlsxPivotTable = {
      sourceSheet: 1,
      rowFields: [],
      columnFields: [1],
      dataFields: [{ name: 'Sum of salary', field: 3, function: 'sum' }],
      layout: 'compact',
    };
    const { table } = await write('pivot-columns-only', pivot);
    expect(child(table, 'rowFields')).toBeUndefined();
    const items = children(child(table, 'rowItems'), 'i');
    expect(items.map((item) => item.attrs)).toEqual([{}]);
  });

  test('the grand totals: off, their items are left out', async () => {
    const { table } = await write('pivot-no-grand-totals', {
      ...ONE_BY_ONE,
      grandTotalRow: false,
      grandTotalColumn: false,
    });
    // the attribute names read the other way round from Excel's options:
    // rowGrandTotals is the bottom row, colGrandTotals the right-hand column
    expect(table.attrs.rowGrandTotals).toBe('0');
    expect(table.attrs.colGrandTotals).toBe('0');
    expect(child(table, 'rowItems')).toBeUndefined();
    expect(child(table, 'colItems')).toBeUndefined();

    const bottomOnly = await write('pivot-no-grand-total-column', {
      ...ONE_BY_ONE,
      grandTotalColumn: false,
    });
    expect(bottomOnly.table.attrs.rowGrandTotals).toBeUndefined();
    expect(bottomOnly.table.attrs.colGrandTotals).toBe('0');
    expect(child(bottomOnly.table, 'rowItems')).toBeDefined();
    expect(child(bottomOnly.table, 'colItems')).toBeUndefined();

    const rightOnly = await write('pivot-no-grand-total-row', {
      ...ONE_BY_ONE,
      grandTotalRow: false,
    });
    expect(rightOnly.table.attrs.rowGrandTotals).toBe('0');
    expect(rightOnly.table.attrs.colGrandTotals).toBeUndefined();
    expect(child(rightOnly.table, 'rowItems')).toBeUndefined();
    expect(child(rightOnly.table, 'colItems')).toBeDefined();
  });

  test('column subtotals off', async () => {
    const { table } = await write('pivot-no-column-subtotals', {
      sourceSheet: 1,
      rowFields: [0],
      columnFields: [1, 2],
      dataFields: [{ name: 'Sum of salary', field: 3, function: 'sum' }],
      layout: 'compact',
      columnSubtotals: false,
    });
    const fields = children(child(table, 'pivotFields'), 'pivotField');
    expect(fields.map((field) => field.attrs.defaultSubtotal)).toEqual([
      undefined,
      '0',
      '0',
      undefined,
      undefined,
    ]);
  });

  test('the items of a field: listed in the cache in the given order, collapsed ones with sd="0"', async () => {
    const { cache, table, book } = await write('pivot-items', {
      sourceSheet: 1,
      rowFields: [0, 1],
      columnFields: [2],
      dataFields: [{ name: 'Sum of salary', field: 3, function: 'sum' }],
      layout: 'compact',
      fieldItems: [
        {
          field: 0,
          // the order of the rows, not the alphabet; Red is collapsed
          items: [
            { value: 'Blue' },
            { value: 'Red', collapsed: true },
            { value: 'Green' },
          ],
        },
        // numbers
        { field: 2, items: [{ value: 2021 }, { value: 2020 }] },
      ],
    });
    const cacheFields = children(child(cache, 'cacheFields'), 'cacheField');
    const shared = cacheFields.map((field) => child(field, 'sharedItems')!);
    expect(shared[0].attrs).toEqual({ count: '3' });
    expect(shared[0].children.map((n) => [n.name, n.attrs.v])).toEqual([
      ['s', 'Blue'],
      ['s', 'Red'],
      ['s', 'Green'],
    ]);
    expect(shared[2].attrs).toEqual({
      containsSemiMixedTypes: '0',
      containsString: '0',
      containsNumber: '1',
      containsInteger: '1',
      minValue: '2020',
      maxValue: '2021',
      count: '2',
    });
    expect(shared[2].children.map((n) => [n.name, n.attrs.v])).toEqual([
      ['n', '2021'],
      ['n', '2020'],
    ]);
    // the field without a list keeps its empty one
    expect(shared[1].attrs).toEqual({});
    expect(shared[1].children).toEqual([]);

    const fields = children(child(table, 'pivotFields'), 'pivotField');
    const itemsOf = (index: number) =>
      children(child(fields[index], 'items'), 'item').map((i) => i.attrs);
    expect(child(fields[0], 'items')!.attrs.count).toBe('4');
    // x points into the cache's list; the subtotal item comes last
    expect(itemsOf(0)).toEqual([
      { x: '0' },
      { x: '1', sd: '0' },
      { x: '2' },
      { t: 'default' },
    ]);
    expect(itemsOf(2)).toEqual([{ x: '0' }, { x: '1' }, { t: 'default' }]);
    // the placeholder
    expect(itemsOf(1)).toEqual([{ t: 'default' }]);
    // still no records, still rebuilt on load
    expect(cache.attrs).toMatchObject({ refreshOnLoad: '1', saveData: '0' });
    expect(
      Object.keys(book.parts).some((name) => name.includes('Records')),
    ).toBe(false);
  });

  test('a list of items that is not all strings or all numbers is left out', async () => {
    const { cache, table } = await write(
      'pivot-items-unusable',
      {
        ...ONE_BY_ONE,
        fieldItems: [
          { field: 0, items: [{ value: 'Blue' }, { value: 5 }] },
          { field: 1, items: [{ value: '' }] },
        ],
      },
      {},
      false,
    );
    const cacheFields = children(child(cache, 'cacheFields'), 'cacheField');
    expect(
      cacheFields.map((field) => child(field, 'sharedItems')!.children.length),
    ).toEqual([0, 0, 0, 0, 0]);
    const fields = children(child(table, 'pivotFields'), 'pivotField');
    expect(
      children(child(fields[0], 'items'), 'item').map((i) => i.attrs),
    ).toEqual([{ t: 'default' }]);
  });

  test('a long item and one with a literal _xHHHH_', async () => {
    const long = 'L'.repeat(300);
    const { cache, book } = await write(
      'pivot-items-text',
      {
        ...ONE_BY_ONE,
        fieldItems: [
          { field: 0, items: [{ value: long }, { value: 'a_x0041_ & "b"' }] },
        ],
      },
      {},
      false,
    );
    const shared = child(
      children(child(cache, 'cacheFields'), 'cacheField')[0],
      'sharedItems',
    )!;
    expect(shared.attrs).toEqual({ longText: '1', count: '2' });
    // Excel decodes _xHHHH_ in these attributes: a literal one is escaped
    expect(book.parts['xl/pivotCache/pivotCacheDefinition1.xml']).toContain(
      '<s v="a_x005F_x0041_ &amp; &quot;b&quot;"/>',
    );
  });

  test('captions and a number format', async () => {
    const { table, book } = await write('pivot-captions', {
      ...ONE_BY_ONE,
      dataFields: [
        {
          name: 'Salary "total" & <more>',
          field: 3,
          function: 'sum',
          numberFormat: '#,##0.00',
        },
      ],
      captions: {
        grandTotal: 'Total général',
        rowLabels: 'Équipes',
        columnLabels: 'Pays',
      },
    });
    expect(table.attrs).toMatchObject({
      grandTotalCaption: 'Total général',
      rowHeaderCaption: 'Équipes',
      colHeaderCaption: 'Pays',
    });
    const field = children(child(table, 'dataFields'), 'dataField')[0];
    expect(field.attrs.name).toBe('Salary "total" & <more>');
    // the format is registered in styles.xml, although no cell uses it
    const numFmts = children(
      child(book.xml['xl/styles.xml'], 'numFmts'),
      'numFmt',
    );
    const format = numFmts.find((fmt) => fmt.attrs.formatCode === '#,##0.00');
    expect(format).toBeDefined();
    expect(field.attrs.numFmtId).toBe(format!.attrs.numFmtId);
  });

  test('a format code Excel cannot read is dropped and reported', async () => {
    const { table, warnings } = await write('pivot-bad-format', {
      ...ONE_BY_ONE,
      dataFields: [
        {
          name: 'Sum of salary',
          field: 3,
          function: 'sum',
          numberFormat: '[bogus',
        },
      ],
    });
    const field = children(child(table, 'dataFields'), 'dataField')[0];
    expect(field.attrs.numFmtId).toBeUndefined();
    expect(warnings.map((warning) => warning.code)).toEqual(['format-dropped']);
  });

  test('field names are escaped in the cache as in the header cells', async () => {
    const names = ['a "b" & <c>', 'tab\there', 'x'];
    const { book } = await writeAndRead('pivot-field-names', [
      pivotSheet({
        sourceSheet: 1,
        rowFields: [0],
        columnFields: [],
        dataFields: [{ name: 'Sum of x', field: 2, function: 'sum' }],
        layout: 'compact',
      }),
      {
        name: 'Data',
        columns: names.map((id) => ({ id })),
        headerRows: [names.map((value) => ({ value }))],
        rows: [{ cells: [{ value: 'k' }, { value: 'l' }, { value: 1 }] }],
        autoFilter: false,
      },
    ]);
    const cache = book.xml['xl/pivotCache/pivotCacheDefinition1.xml'];
    expect(
      children(child(cache, 'cacheFields'), 'cacheField').map(
        (field) => field.attrs.name,
      ),
    ).toEqual(names);
    const header = ['A1', 'B1', 'C1'].map(
      (ref) => book.sheets[1].cells[ref].value,
    );
    expect(header).toEqual(names);
  });

  test('a literal _xHHHH_ in a name is escaped in the cache too', async () => {
    // Excel decodes _xHHHH_ in these attributes as it does in cell text
    const names = ['_x0041_', 'x'];
    const { book } = await writeAndRead('pivot-field-name-escape', [
      pivotSheet({
        sourceSheet: 1,
        rowFields: [0],
        columnFields: [],
        dataFields: [{ name: 'Sum_x0042_', field: 1, function: 'sum' }],
        layout: 'compact',
      }),
      {
        name: 'Data',
        columns: names.map((id) => ({ id })),
        headerRows: [names.map((value) => ({ value }))],
        rows: [{ cells: [{ value: 'k' }, { value: 1 }] }],
        autoFilter: false,
      },
    ]);
    expect(book.parts['xl/pivotCache/pivotCacheDefinition1.xml']).toContain(
      '<cacheField name="_x005F_x0041_"',
    );
    expect(book.parts['xl/pivotTables/pivotTable1.xml']).toContain(
      '<dataField name="Sum_x005F_x0042_"',
    );
    expect(book.sheets[1].cells.A1.value).toBe('_x0041_');
  });

  test('a workbook without a PivotTable has none of the parts', async () => {
    const { book } = await writeAndRead('pivot-none', [dataSheet()]);
    expect(
      Object.keys(book.parts).filter((name) => name.includes('pivot')),
    ).toEqual([]);
    expect(book.parts['[Content_Types].xml']).not.toContain('pivot');
    expect(book.parts['xl/workbook.xml']).not.toContain('pivotCaches');
  });
});

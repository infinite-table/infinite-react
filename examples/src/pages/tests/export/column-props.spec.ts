import { test, expect } from '@testing';

import {
  exportCsv,
  getExportDataInPage,
  lastRow,
  readBook,
  readDownload,
  rowValues,
  saveExportFixture,
} from './exportSpecUtils';
import { orders } from './column-props.data';

// A Group, B Product, C Amount, D Units, E Discount, F State, G Status, H Site.
// Row 2 is Italy, 3-5 its orders, 6 USA, 7-9 its orders, 10 the Grand Total.
const ITALY = 2;
const USA = 6;
const TOTAL = 10;
const ORDER_ROWS = [3, 4, 5, 7, 8, 9];

const sum = (country?: string) =>
  orders
    .filter((o) => !country || o.country === country)
    .reduce((acc, o) => acc + o.amount, 0);

test.describe('Export: the export props of a column', () => {
  test('exportNumberFormat, exportValueFormat and exportStyle in the Excel file', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export"]'),
    );
    expect(fileName).toBe('column-props.xlsx');
    await saveExportFixture(page, 'column-props', bytes);
    const sheet = readBook(bytes).sheets[0];
    const cell = (ref: string) => sheet.cells[ref];

    expect(rowValues(sheet, 1, 8)).toEqual([
      'Group',
      'Product',
      'Amount',
      'Units',
      'Discount',
      'State',
      'Status',
      'Site',
    ]);
    expect(lastRow(sheet)).toBe(TOTAL);

    // ---- the order rows: typed values
    // - State has only a valueFormat function: its label is exported
    // - Status has exportValueFormat: false: the raw code
    // - Site returns a cell: its own text, and a link
    expect(ORDER_ROWS.map((row) => rowValues(sheet, row, 8))).toEqual(
      orders.map((o) => [
        null,
        o.product,
        o.amount,
        o.units,
        o.discount,
        o.status === 'p' ? 'Paid' : 'Sent',
        o.status,
        'Open',
      ]),
    );
    expect(sheet.hyperlinks.map((link) => [link.ref, link.target])).toEqual(
      ORDER_ROWS.map((row, i) => ['H' + row, orders[i].site]),
    );

    // ---- numbers, shown with the column's format
    for (const row of ORDER_ROWS) {
      // exportNumberFormat, which wins over the valueFormat of the column
      expect(cell('C' + row).type, `C${row}`).toBe('number');
      expect(cell('C' + row).style.numFmt, `C${row}`).toBe('$#,##0.00');
      // no exportNumberFormat: the valueFormat (Intl options) as a code
      expect(cell('E' + row).type, `E${row}`).toBe('number');
      expect(cell('E' + row).style.numFmt, `E${row}`).toBe('#,##0%');
      // from the column type
      expect(cell('D' + row).style.numFmt, `D${row}`).toBe('#,##0 "pcs"');
      expect(cell('D' + row).style.font.italic, `D${row}`).toBe(true);
    }
    // a text cell takes no number format
    expect(cell('B3').style.numFmt).toBe('General');
    expect(cell('B3').style.font.italic).toBe(false);

    // ---- exportStyle as a function: only the negative amount is red
    expect(
      ORDER_ROWS.map((row) => cell('C' + row).style.font.color === 'FFC00000'),
    ).toEqual(orders.map((o) => o.amount < 0));

    // ---- group rows and the Grand Total: SUBTOTAL formulas with the format
    const totals: [number, string, number][] = [
      [ITALY, 'SUBTOTAL(9,C3:C5)', sum('Italy')],
      [USA, 'SUBTOTAL(9,C7:C9)', sum('USA')],
      [TOTAL, 'SUBTOTAL(9,C2:C9)', sum()],
    ];
    for (const [row, formula, value] of totals) {
      const total = cell('C' + row);
      expect(total.f, `C${row}`).toBe(formula);
      expect(total.value as number, `C${row}`).toBeCloseTo(value, 9);
      expect(total.style.numFmt, `C${row}`).toBe('$#,##0.00');
      expect(total.style.font.bold, `C${row}`).toBe(true);
    }
    expect(rowValues(sheet, ITALY, 2)).toEqual(['Italy', null]);
    expect(rowValues(sheet, TOTAL, 2)).toEqual(['Grand Total', null]);
    // the other cells of a group row hold no value
    expect(rowValues(sheet, ITALY, 8).slice(3)).toEqual([
      null,
      null,
      null,
      null,
      null,
    ]);
    // the column type's style reaches its column on every row
    expect(cell('D' + ITALY).style.font.italic).toBe(true);
    expect(cell('D' + TOTAL).style.font.italic).toBe(true);
  });

  test('exportValueFormat runs for CSV and is told so; the rest of CSV stays raw', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const { text } = await exportCsv(page, {
      separator: ',',
      decimalSeparator: '.',
    });
    const lines = text.trim().split(/\r?\n/);
    expect(lines[0]).toBe(
      'Group,Product,Amount,Units,Discount,State,Status,Site',
    );
    // the discount is the text its exportValueFormat returns for CSV; the
    // state is the raw code (CSV doesn't use the valueFormat); the site is the
    // raw address (its function only changes Excel)
    const orderLines = lines.filter((line) => line.startsWith(','));
    expect(orderLines).toEqual(
      orders.map(
        (o) =>
          `,${o.product},${o.amount},${o.units},${Math.round(
            o.discount * 100,
          )}%,${o.status},${o.status},${o.site}`,
      ),
    );
  });

  test('getExportData carries the number format and the style of the column', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const data = await getExportDataInPage(page);
    const laptop = data.rows.find(
      (row: any) => row.kind === 'row' && row.id === 1,
    );
    expect(
      laptop.cells.map((cell: any) => [
        cell.value,
        cell.numberFormat,
        cell.style,
      ]),
    ).toEqual([
      [null, undefined, undefined],
      ['Laptop', undefined, undefined],
      [1200.5, '$#,##0.00', undefined],
      [2, '#,##0 "pcs"', { fontStyle: 'italic' }],
      // the valueFormat of the column, as it is
      [0.1, { number: { style: 'percent' }, locale: 'en-US' }, undefined],
      ['Paid', undefined, undefined],
      ['p', undefined, undefined],
      ['https://example.com/orders/1', undefined, undefined],
    ]);
  });
});

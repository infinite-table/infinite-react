import { getCellStyleCascade } from '../components/InfiniteTableRow/columnCellStyling';
import { buildExportModel } from './buildExportModel';
import { snapshotToXlsx } from './exportToExcel';
import { makeSnapshot } from './testing/makeSnapshot';
import { readXlsxBlob } from '../../../utils/xlsx/testing/readXlsx';
import { WarningCollector } from './warnings';

type Row = { id: number; name: string; amount: number };
const data: Row[] = [
  { id: 1, name: 'a', amount: -5 },
  { id: 2, name: 'b', amount: 10 },
];

describe('getCellStyleCascade', () => {
  const param: any = { value: 1 };
  const column: any = { id: 'x' };
  it('applies rowStyle, cellStyle, the group-by column style, then column.style', () => {
    const style = getCellStyleCascade(
      { color: 'base' } as any,
      { color: 'row', fontWeight: 'row' } as any,
      () => ({ color: 'cell', fontStyle: 'cell' }),
      { style: { color: 'reference', textAlign: 'reference' } } as any,
      { ...column, style: (p: any) => ({ color: `column ${p.value}` }) },
      param,
    );
    expect(style).toEqual({
      color: 'column 1',
      fontWeight: 'row',
      fontStyle: 'cell',
      textAlign: 'reference',
    });
  });
  it('keeps each source alone', () => {
    expect(
      getCellStyleCascade(
        undefined,
        { color: 'r' } as any,
        undefined,
        undefined,
        column,
        param,
      ),
    ).toEqual({ color: 'r' });
    expect(
      getCellStyleCascade(
        undefined,
        undefined,
        { color: 'c' } as any,
        undefined,
        column,
        param,
      ),
    ).toEqual({ color: 'c' });
    expect(
      getCellStyleCascade(
        undefined,
        undefined,
        undefined,
        { style: { color: 'g' } } as any,
        column,
        param,
      ),
    ).toEqual({ color: 'g' });
    expect(
      getCellStyleCascade(
        undefined,
        undefined,
        undefined,
        undefined,
        { ...column, style: { color: 'o' } },
        param,
      ),
    ).toEqual({ color: 'o' });
    expect(
      getCellStyleCascade(
        undefined,
        undefined,
        undefined,
        undefined,
        column,
        param,
      ),
    ).toBeUndefined();
  });
});

describe('styles: true', () => {
  const seen: any[] = [];
  const snapshot = () =>
    makeSnapshot<Row>({
      data,
      primaryKey: 'id',
      rowStyle: (p: any) => {
        seen.push(['row', p.inExport, p.rowIndex, p.value]);
        return p.data.id === 2
          ? { backgroundColor: '#eeeeee', height: 30 }
          : undefined;
      },
      columns: [
        {
          id: 'name',
          field: 'name',
          header: 'Name',
          headerStyle: { color: '#ff0000', width: 300 } as any,
          align: 'end',
        },
        {
          id: 'amount',
          field: 'amount',
          header: 'Amount',
          computedDataType: 'number',
          headerStyle: () => ({ color: 'blue' }),
          style: (p: any) => {
            seen.push(['cell', p.inExport, p.inEdit, p.rowActive]);
            return p.value < 0
              ? { color: '#c00000', fontWeight: 700 }
              : { color: 'var(--infinite-cell-color)' };
          },
        },
      ],
    });

  it('carries the cascade over, with inExport and no live UI state', () => {
    seen.length = 0;
    const warnings = new WarningCollector();
    const model = buildExportModel(
      snapshot(),
      { styles: true },
      'excel',
      warnings,
    );
    const rows = Array.from(model.rows(), (r) =>
      r.cells.map((c) => c.cell.style),
    );
    expect(rows[0]).toEqual([
      { textAlign: 'right' },
      { color: '#c00000', fontWeight: 700 },
    ]);
    // the theme variable is skipped; height isn't an Excel style
    expect(rows[1]).toEqual([
      { backgroundColor: '#eeeeee', textAlign: 'right' },
      { backgroundColor: '#eeeeee' },
    ]);
    expect(seen).toContainEqual(['row', true, 0, undefined]);
    expect(seen).toContainEqual(['cell', true, false, false]);
    // header: the static headerStyle object, the header alignment; the
    // headerStyle function is reported
    expect(model.headerRows[0][0]!.style).toEqual({
      fontWeight: 'bold',
      backgroundColor: '#F2F2F2',
      color: '#ff0000',
      textAlign: 'right',
    });
    expect(model.headerRows[0][1]!.style).toBeUndefined();
    expect(warnings.toList().map((w) => w.code)).toContain('styles-dropped');
  });

  it('reads no grid style without styles: true', () => {
    seen.length = 0;
    const model = buildExportModel(
      snapshot(),
      {},
      'excel',
      new WarningCollector(),
    );
    const rows = Array.from(model.rows(), (r) =>
      r.cells.map((c) => c.cell.style),
    );
    expect(rows).toEqual([
      [undefined, undefined],
      [undefined, undefined],
    ]);
    expect(seen).toEqual([]);
  });

  it('writes the styles into the file', async () => {
    const blob = await snapshotToXlsx(
      snapshot(),
      { styles: true },
      new WarningCollector(),
    );
    const sheet = (await readXlsxBlob(blob)).sheets[0];
    expect(sheet.cells.B2.style.font.color).toBe('FFC00000');
    expect(sheet.cells.B2.style.font.bold).toBe(true);
    expect(sheet.cells.A3.style.fill).toBe('FFEEEEEE');
    expect(sheet.cells.A2.style.alignment?.horizontal).toBe('right');
  });

  it('applies a style returned from the cell callback in place of the default', async () => {
    const blob = await snapshotToXlsx(
      snapshot(),
      {
        cell: ({ cell, column }) =>
          column.id === 'name'
            ? { ...cell, style: { backgroundColor: 'rgb(0, 128, 0)' } }
            : undefined,
      },
      new WarningCollector(),
    );
    const sheet = (await readXlsxBlob(blob)).sheets[0];
    expect(sheet.cells.A2.style.fill).toBe('FF008000');
  });
});

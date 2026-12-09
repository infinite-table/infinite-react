/**
 * @jest-environment jsdom
 *
 * The export functions from the Vue entry, on a mounted grid: exportToCsv
 * (download: false) and getExportData, with the api held in a ref() and as a
 * spread copy.
 */
import { createApp, defineComponent, h, nextTick, ref } from 'vue';
import type { App } from 'vue';

import * as entry from '../../../index.vue';

const { DataSource, InfiniteTable, exportToCsv, getExportData } = entry;

type Person = { id: number; name: string; age: number; birthDate: string };

const people: Person[] = [
  { id: 1, name: 'Ana', age: 30, birthDate: '1990-05-01' },
  { id: 2, name: 'Bob', age: 40, birthDate: '1980-01-15' },
  { id: 3, name: 'Cid', age: 50, birthDate: '1970-12-31' },
];

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
(globalThis as any).ResizeObserver = ResizeObserverMock;

async function flush(ms = 30) {
  await nextTick();
  await Promise.resolve();
  await new Promise((resolve) => setTimeout(resolve, ms));
  await nextTick();
}

async function blobText(blob: Blob): Promise<string> {
  if (typeof (blob as any).text === 'function') {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe('export from the Vue entry', () => {
  let container: HTMLElement;
  let app: App | null = null;

  afterEach(async () => {
    app?.unmount();
    app = null;
    container?.remove();
    await flush(10);
  });

  const mount = async () => {
    container = document.createElement('div');
    document.body.appendChild(container);
    const apiRef = ref<any>(null);

    const Root = defineComponent({
      setup() {
        return () =>
          h(DataSource, { primaryKey: 'id', data: people } as any, {
            default: () =>
              h(InfiniteTable, {
                columns: {
                  name: { field: 'name', header: 'Name' },
                  age: { field: 'age', header: 'Age', type: 'number' },
                  birthDate: {
                    field: 'birthDate',
                    header: 'Born',
                    dataType: 'date',
                  },
                },
                onReady: ({ api }: any) => {
                  apiRef.value = api;
                },
              } as any),
          });
      },
    });
    app = createApp(Root);
    app.mount(container);
    await flush();
    return apiRef;
  };

  test('the three functions are exported', () => {
    expect(typeof entry.exportToExcel).toBe('function');
    expect(typeof entry.exportToCsv).toBe('function');
    expect(typeof entry.getExportData).toBe('function');
  });

  test('exportToCsv writes the grid, with the api in a ref and as a spread copy', async () => {
    const apiRef = await mount();
    expect(apiRef.value).toBeTruthy();

    const expected =
      'Name,Age,Born\r\nAna,30,1990-05-01\r\nBob,40,1980-01-15\r\nCid,50,1970-12-31';
    const fromRef = await exportToCsv(apiRef.value, {
      download: false,
      separator: ',',
      decimalSeparator: '.',
    });
    expect(await blobText(fromRef)).toBe(expected);

    const copy = { ...apiRef.value };
    const fromCopy = await exportToCsv(copy, {
      download: false,
      separator: ',',
      decimalSeparator: '.',
    });
    expect(await blobText(fromCopy)).toBe(expected);
  });

  test('getExportData returns typed cells', async () => {
    const apiRef = await mount();
    const data = getExportData(apiRef.value);
    expect(data.columns.map((c) => c.header)).toEqual(['Name', 'Age', 'Born']);
    const rows = Array.from(data.rows);
    expect(rows.map((r) => r.id)).toEqual([1, 2, 3]);
    expect(rows[0].cells[1].value).toBe(30);
    const born = rows[0].cells[2].value as Date;
    expect(born).toBeInstanceOf(Date);
    expect([born.getFullYear(), born.getMonth() + 1, born.getDate()]).toEqual([
      1990, 5, 1,
    ]);
    expect(rows[0].cells[2].rawValue).toBe('1990-05-01');
  });

  test('a column definition in the columns list is computed like a grid column', async () => {
    const apiRef = await mount();
    const data = getExportData<Person>(apiRef.value, {
      columns: [
        'name',
        {
          id: 'older',
          header: 'In 10 years',
          type: 'number',
          defaultWidth: 150,
          valueGetter: ({ data }) => data.age + 10,
        },
        { id: 'label', field: 'name', defaultFlex: 1 },
      ],
    });
    expect(data.columns.map((c) => [c.id, c.header])).toEqual([
      ['name', 'Name'],
      ['older', 'In 10 years'],
      // no header: the field's name, as in the grid
      ['label', 'name'],
    ]);
    // a flex definition takes columnDefaultWidth, never a share of the grid
    expect(data.columns.slice(1).map((c) => c.width)).toEqual([150, 200]);
    const rows = Array.from(data.rows);
    expect(rows.map((r) => r.cells.map((c) => c.value))).toEqual([
      ['Ana', 40, 'Ana'],
      ['Bob', 50, 'Bob'],
      ['Cid', 60, 'Cid'],
    ]);
  });

  test('a destroyed grid fails with EXPORT007', async () => {
    const apiRef = await mount();
    const api = apiRef.value;
    app!.unmount();
    app = null;
    await flush(10);
    expect(() => getExportData(api)).toThrow(
      expect.objectContaining({ code: 'EXPORT007' }),
    );
    await expect(exportToCsv(api, { download: false })).rejects.toMatchObject({
      code: 'EXPORT007',
    });
  });
});

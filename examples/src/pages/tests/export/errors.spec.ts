import { test, expect, type Page } from '@testing';

import {
  countObjectUrls,
  getObjectUrlCount,
  readBook,
  readDownload,
  rowValues,
} from './exportSpecUtils';

const exportError = (code: string) => ({
  ok: false,
  error: expect.objectContaining({
    name: 'InfiniteTableExportError',
    code,
    isError: true,
    message: expect.stringContaining(`[${code}]`),
  }),
});

const abortError = {
  ok: false,
  error: expect.objectContaining({ name: 'AbortError' }),
};

/**
 * Nothing was downloaded: no object URL was made, and the browser saw only
 * the download of one click on the Export button afterwards.
 */
async function expectNoDownloadSoFar(page: Page) {
  expect(await getObjectUrlCount(page)).toBe(0);
  let downloads = 0;
  page.on('download', () => downloads++);
  await readDownload(page, () => page.click('[data-name="export"]'));
  expect(downloads).toBe(1);
  expect(await getObjectUrlCount(page)).toBe(1);
}

test.describe('Export: errors and state', () => {
  test('a signal aborted before the call rejects (AbortError, or the given reason) and nothing is downloaded', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await countObjectUrls(page);

    const results = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const api = (window as any).INFINITE_GRID_API;
      const aborted = new AbortController();
      aborted.abort();
      const withReason = new AbortController();
      withReason.abort(new Error('stopped by the user'));
      return [
        await x.settle(() => x.exportToExcel(api, { signal: aborted.signal })),
        await x.settle(() => x.exportToCsv(api, { signal: aborted.signal })),
        await x.settle(() =>
          x.exportToExcel(api, { signal: withReason.signal }),
        ),
      ];
    });
    expect(results[0]).toEqual(abortError);
    expect(results[0].error.isDOMException).toBe(true);
    expect(results[1]).toEqual(abortError);
    expect(results[2]).toMatchObject({
      ok: false,
      error: { name: 'Error', message: 'stopped by the user' },
    });

    await expectNoDownloadSoFar(page);
  });

  test('a signal aborted while the export runs rejects and nothing is downloaded', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await countObjectUrls(page);

    const results = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const api = (window as any).INFINITE_GRID_API;

      // aborted right after the call: the export has started
      const afterCall = new AbortController();
      const first = x.settle(() => {
        const promise = x.exportToExcel(api, { signal: afterCall.signal });
        afterCall.abort();
        return promise;
      });

      // aborted from the cell callback: the rows are being written
      const whileWriting = new AbortController();
      let cellCalls = 0;
      const second = x.settle(() =>
        x.exportToExcel(api, {
          signal: whileWriting.signal,
          cell: () => {
            cellCalls++;
            whileWriting.abort();
            return undefined;
          },
        }),
      );
      return {
        first: await first,
        second: await second,
        cellCalls,
      };
    });
    expect(results.first).toEqual(abortError);
    expect(results.second).toEqual(abortError);
    expect(results.cellCalls).toBeGreaterThan(0);

    await expectNoDownloadSoFar(page);
  });

  test('EXPORT003 while the data source is loading, then the export works once the data is there', async ({
    page,
  }) => {
    await page.addInitScript(() => {
      (window as any).__HOLD_DATA__ = true;
    });
    await page.waitForInfiniteReady();
    await page.waitForFunction(
      () => typeof (window as any).__releaseData === 'function',
    );

    const whileLoading = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const api = (window as any).INFINITE_GRID_API;
      return [
        await x.settle(() => x.exportToExcel(api, { download: false })),
        await x.settle(() => x.exportToCsv(api, { download: false })),
        await x.settle(() => x.getExportData(api)),
      ];
    });
    expect(whileLoading).toEqual([
      exportError('EXPORT003'),
      exportError('EXPORT003'),
      exportError('EXPORT003'),
    ]);

    await page.evaluate(() => (window as any).__releaseData());
    await page.waitForInfiniteSelector();

    const bytes: number[] = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const blob = await x.exportToExcel((window as any).INFINITE_GRID_API, {
        download: false,
      });
      return x.bytes(blob);
    });
    const sheet = readBook(new Uint8Array(bytes)).sheets[0];
    expect(rowValues(sheet, 2, 3)).toEqual([1, 'one', 10]);
    expect(rowValues(sheet, 4, 3)).toEqual([3, 'three', 30]);
  });

  test('EXPORT007 for an object that is not a grid api', async ({ page }) => {
    await page.waitForInfinite();

    const results = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const handMade = {
        getState: () => ({}),
        dataSourceApi: {},
        __getContext: 'not a function',
      };
      return [
        await x.settle(() => x.exportToExcel(handMade, { download: false })),
        await x.settle(() => x.exportToExcel({}, { download: false })),
        await x.settle(() => x.exportToExcel(null, { download: false })),
        await x.settle(() => x.exportToCsv(handMade, { download: false })),
        await x.settle(() => x.getExportData(handMade)),
      ];
    });
    for (const result of results) {
      expect(result).toEqual(exportError('EXPORT007'));
    }
  });

  test('EXPORT007 for the api of a grid that was destroyed', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await page.evaluate(() => {
      (window as any).__savedApi = (window as any).INFINITE_GRID_API;
    });

    await page.click('[data-name="toggle-grid"]');
    await expect(page.locator('.InfiniteColumnCell')).toHaveCount(0);

    const results = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const api = (window as any).__savedApi;
      return [
        await x.settle(() => x.exportToExcel(api, { download: false })),
        await x.settle(() => x.exportToCsv(api, { download: false })),
        await x.settle(() => x.getExportData(api)),
      ];
    });
    expect(results).toEqual([
      exportError('EXPORT007'),
      exportError('EXPORT007'),
      exportError('EXPORT007'),
    ]);
  });

  test('a spread copy of the api exports the grid', async ({ page }) => {
    await page.waitForInfinite();

    const { bytes, rowCount } = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const copy = { ...(window as any).INFINITE_GRID_API };
      const blob = await x.exportToExcel(copy, { download: false });
      const data = x.getExportData(copy);
      return {
        bytes: await x.bytes(blob),
        rowCount: Array.from(data.rows as Iterable<unknown>).length,
      };
    });
    expect(rowCount).toBe(3);
    const sheet = readBook(new Uint8Array(bytes)).sheets[0];
    expect(rowValues(sheet, 1, 3)).toEqual(['Id', 'Name', 'Value']);
    expect(rowValues(sheet, 3, 3)).toEqual([2, 'two', 20]);
  });

  test('an error thrown by the cell callback rejects the export unchanged, and nothing is downloaded', async ({
    page,
  }) => {
    await page.waitForInfinite();
    await countObjectUrls(page);

    const result = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const api = (window as any).INFINITE_GRID_API;
      const thrown = new TypeError('boom from the cell callback');
      let caught: unknown;
      try {
        await x.exportToExcel(api, {
          cell: (params: any) => {
            if (params.rawValue === 20) {
              throw thrown;
            }
            return undefined;
          },
        });
      } catch (error) {
        caught = error;
      }
      return {
        same: caught === thrown,
        csv: await x.settle(() =>
          x.exportToCsv(api, {
            cell: () => {
              throw new Error('boom in csv');
            },
          }),
        ),
      };
    });
    expect(result.same).toBe(true);
    expect(result.csv).toMatchObject({
      ok: false,
      error: { name: 'Error', message: 'boom in csv' },
    });

    await expectNoDownloadSoFar(page);
  });

  test('updateData followed at once by an export: the file has the new value', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const { bytes, csv } = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const api = (window as any).INFINITE_GRID_API;
      api.dataSourceApi.updateData({ id: 2, value: 222 });
      const blob = await x.exportToExcel(api, { download: false });

      api.dataSourceApi.updateData({ id: 3, name: 'THREE' });
      const csvBlob: Blob = await x.exportToCsv(api, {
        download: false,
        separator: ',',
      });
      return { bytes: await x.bytes(blob), csv: await csvBlob.text() };
    });
    const sheet = readBook(new Uint8Array(bytes)).sheets[0];
    expect(rowValues(sheet, 3, 3)).toEqual([2, 'two', 222]);
    expect(csv.split('\r\n')[3]).toBe('3,THREE,30');
  });

  test('updateData + export with the main thread busy right after the call: each file has the new value', async ({
    page,
  }) => {
    await page.waitForInfinite();

    // the busy main thread makes the DataSource commit timer and a frame
    // fall due together: the export must still wait for the new rows
    const values = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const api = (window as any).INFINITE_GRID_API;
      const values: string[] = [];
      for (let i = 1; i <= 5; i++) {
        api.dataSourceApi.updateData({ id: 2, value: 100 + i });
        const promise = x.exportToCsv(api, {
          download: false,
          separator: ',',
        });
        const end = performance.now() + 20;
        while (performance.now() < end) {
          // busy
        }
        const blob: Blob = await promise;
        values.push((await blob.text()).split('\r\n')[2]);
      }
      return values;
    });
    expect(values).toEqual([
      '2,two,101',
      '2,two,102',
      '2,two,103',
      '2,two,104',
      '2,two,105',
    ]);
  });

  test('with no animation frames and a hidden document, updateData + export still resolves with the new value', async ({
    page,
  }) => {
    test.setTimeout(15000);
    await page.waitForInfinite();

    const result = await page.evaluate(async () => {
      const x = (window as any).__EXPORT__;
      const api = (window as any).INFINITE_GRID_API;
      (window as any).requestAnimationFrame = () => 0;
      Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
      });
      Object.defineProperty(document, 'hidden', {
        configurable: true,
        get: () => true,
      });

      api.dataSourceApi.updateData({ id: 1, name: 'ONE', value: 111 });
      const exported = x
        .exportToExcel(api, { download: false })
        .then((blob: Blob) => x.bytes(blob));
      // reports a hang as a failure instead of a test timeout
      const hang = new Promise((resolve) =>
        setTimeout(() => resolve('no result after 5s'), 5000),
      );
      return Promise.race([exported, hang]);
    });
    expect(Array.isArray(result), String(result)).toBe(true);
    const sheet = readBook(new Uint8Array(result as number[])).sheets[0];
    expect(rowValues(sheet, 2, 3)).toEqual([1, 'ONE', 111]);
  });
});

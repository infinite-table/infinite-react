import { test, expect } from '@testing';

// the nodes of the page: Documents (Private, Public), Desktop (notes.txt),
// readme.md. Each test makes its calls in one batch and expects the nodes
// shown when each call is committed on its own.
export default test.describe
  .parallel('Order of the changes to a tree in one batch', () => {
  test('nodes inserted before the same node keep the order of the calls', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();

    expect(await rowModel.getRenderedRowCount()).toBe(6);

    await page.evaluate(async () => {
      const api = (window as any).DATA_SOURCE_API;
      api.insertData(
        { id: '4', name: 'a.txt' },
        { position: 'before', nodePath: ['3'] },
      );
      api.insertData(
        { id: '5', name: 'b.txt' },
        { position: 'before', primaryKey: '3' },
      );
      api.insertData(
        { id: '6', name: 'c.txt' },
        { position: 'before', nodePath: ['1', '11'] },
      );
      await api.insertData(
        { id: '7', name: 'd.txt' },
        { position: 'before', nodePath: ['1', '11'] },
      );
    });

    await expect
      .poll(() => rowModel.getTextForColumnCells({ colId: 'name' }))
      .toEqual([
        'Documents',
        'Private',
        'c.txt',
        'd.txt',
        'Public',
        'Desktop',
        'notes.txt',
        'a.txt',
        'b.txt',
        'readme.md',
      ]);
  });

  test('a node inserted before a node that is then removed takes its place', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();

    expect(await rowModel.getRenderedRowCount()).toBe(6);

    await page.evaluate(async () => {
      const api = (window as any).DATA_SOURCE_API;
      api.insertData(
        { id: '4', name: 'a.txt' },
        { position: 'before', nodePath: ['2'] },
      );
      await api.removeDataByNodePath(['2']);
    });

    await expect
      .poll(() => rowModel.getTextForColumnCells({ colId: 'name' }))
      .toEqual(['Documents', 'Private', 'Public', 'a.txt', 'readme.md']);
  });

  test('nodes inserted before the first top-level node keep the order of the calls', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();

    expect(await rowModel.getRenderedRowCount()).toBe(6);

    await page.evaluate(async () => {
      const api = (window as any).DATA_SOURCE_API;
      api.insertData(
        { id: '4', name: 'a.txt' },
        { position: 'before', nodePath: ['1'] },
      );
      await api.insertData(
        { id: '5', name: 'b.txt' },
        { position: 'before', nodePath: ['1'] },
      );
    });

    await expect
      .poll(() => rowModel.getTextForColumnCells({ colId: 'name' }))
      .toEqual([
        'a.txt',
        'b.txt',
        'Documents',
        'Private',
        'Public',
        'Desktop',
        'notes.txt',
        'readme.md',
      ]);
  });
});

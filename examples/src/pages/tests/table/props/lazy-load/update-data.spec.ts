import { test, expect } from '@testing';

export default test.describe
  .parallel('Lazy load: changing the loaded rows', () => {
  test('updateData changes a loaded row, and the change stays when other batches load', async ({
    page,
    apiModel,
    rowModel,
  }) => {
    await page.waitForInfinite();
    const cell = { colId: 'name', rowIndex: 3 };
    expect(await rowModel.getTextForCell(cell)).toBe('Row 3');

    await apiModel.evaluateDataSource((api) =>
      api.updateData({ id: 3, name: 'Changed' }),
    );
    await expect.poll(() => rowModel.getTextForCell(cell)).toBe('Changed');

    // the rows of another batch load, and the change is kept
    await apiModel.evaluate((api) => api.scrollRowIntoView(150));
    await expect
      .poll(() =>
        apiModel.evaluateDataSource(
          (api) => api.getRowInfoByIndex(150)?.data?.name,
        ),
      )
      .toBe('Row 150');
    await apiModel.evaluate((api) => api.scrollRowIntoView(0));
    await expect.poll(() => rowModel.getTextForCell(cell)).toBe('Changed');
    expect(
      await apiModel.evaluateDataSource(
        (api) => api.getDataByPrimaryKey(3)?.name,
      ),
    ).toBe('Changed');
  });

  test('an inline edit stays', async ({
    page,
    apiModel,
    editModel,
    rowModel,
  }) => {
    await page.waitForInfinite();
    const cell = { colId: 'name', rowIndex: 1 };
    expect(await rowModel.getTextForCell(cell)).toBe('Row 1');

    await editModel.startEdit({ event: 'dblclick', value: 'Edited', ...cell });
    expect(await editModel.isEditorOpen(cell)).toBe(true);
    await editModel.confirmEdit(cell);

    await expect.poll(() => rowModel.getTextForCell(cell)).toBe('Edited');

    await apiModel.evaluate((api) => api.scrollRowIntoView(150));
    await expect
      .poll(() =>
        apiModel.evaluateDataSource(
          (api) => api.getRowInfoByIndex(150)?.data?.name,
        ),
      )
      .toBe('Row 150');
    await apiModel.evaluate((api) => api.scrollRowIntoView(0));
    await expect.poll(() => rowModel.getTextForCell(cell)).toBe('Edited');
  });
});

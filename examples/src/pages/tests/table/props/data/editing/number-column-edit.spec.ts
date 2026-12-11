import { test, expect, Page } from '@testing';

const getValue = (page: Page, id: number, field: string) =>
  page.evaluate(
    ({ id, field }) =>
      (window as any).DATA_SOURCE_API.getDataByPrimaryKey(id)?.[field],
    { id, field },
  );

export default test.describe.parallel('Editing a number column', () => {
  test('the built-in editor saves a number', async ({ page, editModel }) => {
    await page.waitForInfinite();

    const cell = { colId: 'age', rowIndex: 0 };
    expect(await getValue(page, 1, 'age')).toBe(20);

    await editModel.startEdit({ event: 'dblclick', value: '35', ...cell });
    await editModel.confirmEdit(cell);
    await expect.poll(() => getValue(page, 1, 'age')).toBe(35);

    await editModel.startEdit({ event: 'dblclick', value: ' -7.5 ', ...cell });
    await editModel.confirmEdit(cell);
    await expect.poll(() => getValue(page, 1, 'age')).toBe(-7.5);
  });

  test('text that is not a number is saved as it is', async ({
    page,
    editModel,
  }) => {
    await page.waitForInfinite();

    const cell = { colId: 'age', rowIndex: 1 };

    await editModel.startEdit({ event: 'dblclick', value: 'abc', ...cell });
    await editModel.confirmEdit(cell);
    await expect.poll(() => getValue(page, 2, 'age')).toBe('abc');

    // an empty editor
    await editModel.startEdit({ event: 'dblclick', ...cell });
    await editModel.getCellEditor(cell).fill('');
    await editModel.confirmEdit(cell);
    await expect.poll(() => getValue(page, 2, 'age')).toBe('');
  });

  test('a column that is not a number column keeps the text', async ({
    page,
    editModel,
  }) => {
    await page.waitForInfinite();

    const cell = { colId: 'firstName', rowIndex: 0 };

    await editModel.startEdit({ event: 'dblclick', value: '42', ...cell });
    await editModel.confirmEdit(cell);
    await expect.poll(() => getValue(page, 1, 'firstName')).toBe('42');
  });
});

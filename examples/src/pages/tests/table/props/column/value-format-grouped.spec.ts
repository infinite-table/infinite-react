import { test, expect } from '@testing';

export default test.describe('Column valueFormat with grouping', () => {
  test('the label of a group follows the format of the grouped column', async ({
    page,
    rowModel,
  }) => {
    await page.waitForInfinite();
    const column = (colId: string) => rowModel.getTextForColumnCells({ colId });

    // grouped by share: 25% (two orders), 50%, 12.5%
    expect(await column('group-by')).toEqual([
      '25%',
      '',
      '',
      '50%',
      '',
      '12.5%',
      '',
    ]);

    // the group rows show the sum of the amounts, in the format of the column
    expect(await column('amount')).toEqual([
      '$770.50',
      '$1,200.50',
      '-$430.00',
      '$25.00',
      '$25.00',
      '$150.00',
      '$150.00',
    ]);

    // the grouped column itself: a group row holds the value of its group
    expect(await column('share')).toEqual([
      '25%',
      '25%',
      '25%',
      '50%',
      '50%',
      '12.5%',
      '12.5%',
    ]);
  });
});

import { enrichSortInfoFromGroupBy } from './enrichSortInfoFromGroupBy';

type Row = { language: string; license: string; age: number };

const groupBy = [{ field: 'language' as const }, { field: 'license' as const }];

describe('enrichSortInfoFromGroupBy', () => {
  test('fills field from groupBy when id is group-by', () => {
    const result = enrichSortInfoFromGroupBy<Row>(
      [{ id: 'group-by', dir: 1 }],
      groupBy,
    );

    expect(result).toEqual([
      { id: 'group-by', dir: 1, field: ['language', 'license'] },
    ]);
  });

  test('fills field for a multi-column group-by-<field> id', () => {
    const result = enrichSortInfoFromGroupBy<Row>(
      [{ id: 'group-by-license', dir: -1 }],
      groupBy,
    );

    expect(result).toEqual([
      { id: 'group-by-license', dir: -1, field: 'license' },
    ]);
  });

  test('gives the same function for a groupBy valueGetter, every time', () => {
    const groupByWithValueGetter = [
      {
        field: 'language' as const,
        valueGetter: ({ data }: { data: Row }) => data.language.toLowerCase(),
      },
      { field: 'license' as const },
    ];
    const enrich = (dir: 1 | -1) =>
      enrichSortInfoFromGroupBy<Row>(
        [{ id: 'group-by', dir }],
        groupByWithValueGetter,
      )![0].field as any[];

    const fields = enrich(1);

    expect(fields[0]({ language: 'TS', license: 'MIT', age: 1 })).toBe('ts');
    expect(fields[1]).toBe('license');
    expect(enrich(-1)[0]).toBe(fields[0]);
  });

  test('leaves sortInfo unchanged when field is already set', () => {
    const sortInfo = [
      { id: 'group-by', dir: 1 as const, field: 'age' as const },
    ];
    expect(enrichSortInfoFromGroupBy<Row>(sortInfo, groupBy)).toBe(sortInfo);
  });

  test('returns the same reference when there is nothing to enrich', () => {
    const sortInfo = [{ field: 'age' as const, dir: 1 as const }];
    expect(enrichSortInfoFromGroupBy<Row>(sortInfo, groupBy)).toBe(sortInfo);
  });
});

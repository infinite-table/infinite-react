import { Indexer } from '../../components/DataSource/Indexer';
import type {
  LazyGroupDataDeepMap,
  LazyGroupDataItem,
} from '../../components/DataSource/types';
import { DeepMap } from '../DeepMap';
import { LAZY_ROOT_KEY_FOR_GROUPS, lazyGroup } from './index';

type Developer = {
  id: number;
  country: string;
  stack: string;
  salary: number;
};

function lazyGroupOf(
  children: LazyGroupDataItem<Developer>[],
  pivot: { field: keyof Developer }[] | undefined,
) {
  const rootData: LazyGroupDataDeepMap<Developer> = new DeepMap();
  rootData.set([LAZY_ROOT_KEY_FOR_GROUPS], {
    children,
    childrenLoading: false,
    childrenAvailable: true,
    cache: false,
    totalCount: children.length,
  });

  return lazyGroup<Developer>(
    {
      groupBy: [{ field: 'country' }],
      pivot,
      indexer: new Indexer<Developer>(),
      toPrimaryKey: (item) => item.id,
    },
    rootData,
  );
}

describe('lazyGroup - pivot data of the rows', () => {
  test('reads the pivot values and totals of each row', () => {
    const result = lazyGroupOf(
      [
        {
          data: { country: 'France' },
          keys: ['France'],
          aggregations: { salary: 300 },
          pivot: {
            totals: { salary: 300 },
            values: {
              backend: { totals: { salary: 100 } },
              frontend: { totals: { salary: 200 } },
            },
          },
        },
      ],
      [{ field: 'stack' }],
    );

    const france = result.deepMap.get(['France'])!;

    expect(france.reducerResults).toEqual({ salary: 300 });
    expect(france.pivotDeepMap!.get(['backend'])!.reducerResults).toEqual({
      salary: 100,
    });
    expect(france.pivotDeepMap!.get(['frontend'])!.reducerResults).toEqual({
      salary: 200,
    });
    expect(result.topLevelPivotColumns!.topDownKeys()).toEqual([
      ['backend'],
      ['frontend'],
    ]);
  });

  test('accepts a row without pivot data', () => {
    const result = lazyGroupOf(
      [
        {
          data: { country: 'France' },
          keys: ['France'],
          aggregations: { salary: 300 },
          pivot: {
            totals: { salary: 300 },
            values: { backend: { totals: { salary: 300 } } },
          },
        },
        // no `pivot` here
        {
          data: { country: 'Italy' },
          keys: ['Italy'],
          aggregations: { salary: 50 },
        },
      ],
      [{ field: 'stack' }],
    );

    const italy = result.deepMap.get(['Italy'])!;

    expect(italy.reducerResults).toEqual({ salary: 50 });
    expect(italy.pivotDeepMap!.topDownKeys()).toEqual([]);
    expect(result.topLevelPivotColumns!.topDownKeys()).toEqual([['backend']]);
  });

  test('accepts rows without pivot data when there are no pivot columns', () => {
    const result = lazyGroupOf(
      [
        {
          data: { country: 'France' },
          keys: ['France'],
          aggregations: { salary: 300 },
        },
        {
          data: { country: 'Italy' },
          keys: ['Italy'],
          aggregations: { salary: 50 },
        },
      ],
      [],
    );

    expect(result.deepMap.topDownKeys()).toEqual([['France'], ['Italy']]);
    expect(result.deepMap.get(['France'])!.reducerResults).toEqual({
      salary: 300,
    });
    expect(result.deepMap.get(['Italy'])!.pivotDeepMap!.topDownKeys()).toEqual(
      [],
    );
    expect(result.topLevelPivotColumns!.topDownKeys()).toEqual([]);
  });
});

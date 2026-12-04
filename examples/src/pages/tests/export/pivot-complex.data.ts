import type {
  DataSourceGroupBy,
  DataSourcePivotBy,
  DataSourcePropAggregationReducers,
  DataSourcePropGroupRowsStateObject,
  InfiniteTableColumn,
} from '@infinite-table/infinite-react';

export type Sale = {
  id: number;
  region: string;
  country: string;
  city: string;
  year: number;
  channel: string;
  amount: number;
  units: number;
  price: number;
};

/**
 * The cities, in the order the grid meets them (not alphabetical), and the
 * year / channel pairs each one sold in. A missing pair is an empty cell in
 * the pivot.
 */
const CITIES: [string, string, string, string[]][] = [
  [
    'Europe',
    'France',
    'Paris',
    ['2023 Online', '2023 Store', '2024 Online', '2024 Store'],
  ],
  ['Americas', 'USA', 'New York', ['2023 Online', '2024 Online', '2024 Store']],
  ['Europe', 'Germany', 'Berlin', ['2023 Online', '2024 Store']],
  ['Asia', 'Japan', 'Tokyo', ['2023 Store', '2024 Online', '2024 Store']],
  ['Americas', 'Brazil', 'Sao Paulo', ['2024 Online']],
  ['Europe', 'France', 'Lyon', ['2023 Store', '2024 Online']],
  ['Americas', 'USA', 'Chicago', ['2023 Online', '2023 Store', '2024 Store']],
  ['Asia', 'Japan', 'Osaka', ['2023 Online', '2023 Store']],
  ['Asia', 'India', 'Mumbai', ['2024 Online', '2024 Store']],
];

function buildSales(): Sale[] {
  const result: Sale[] = [];
  let id = 1;
  CITIES.forEach(([region, country, city, pairs], cityIndex) => {
    pairs.forEach((pair, pairIndex) => {
      const [year, channel] = pair.split(' ');
      // one or two sales per pair, with amounts that aren't round
      const count = (cityIndex + pairIndex) % 2 === 0 ? 2 : 1;
      for (let i = 0; i < count; i++) {
        const units = 1 + ((cityIndex * 7 + pairIndex * 3 + i * 5) % 9);
        const price = 10 + ((cityIndex * 13 + pairIndex * 5 + i * 11) % 40) / 4;
        result.push({
          id: id++,
          region,
          country,
          city,
          year: Number(year),
          channel,
          units,
          price,
          amount: units * price,
        });
      }
    });
  });
  return result;
}

export const complexSales: Sale[] = buildSales();

export const complexColumns: Record<string, InfiniteTableColumn<Sale>> = {
  id: { field: 'id', header: 'Id' },
  region: { field: 'region', header: 'Region' },
  country: { field: 'country', header: 'Country' },
  city: { field: 'city', header: 'City' },
  amount: { field: 'amount', header: 'Amount', type: 'number' },
  units: { field: 'units', header: 'Units', type: 'number' },
  price: { field: 'price', header: 'Price', type: 'number' },
};

export const complexGroupBy: DataSourceGroupBy<Sale>[] = [
  { field: 'region' },
  { field: 'country' },
  { field: 'city' },
];

export const complexPivotBy: DataSourcePivotBy<Sale>[] = [
  { field: 'year' },
  { field: 'channel' },
];

export const complexReducers: DataSourcePropAggregationReducers<Sale> = {
  amount: {
    field: 'amount',
    name: 'Revenue',
    initialValue: 0,
    reducer: (acc: number, value: number) => acc + value,
  },
  units: {
    field: 'units',
    name: 'Units',
    initialValue: 0,
    reducer: (acc: number, value: number) => acc + value,
  },
  price: {
    field: 'price',
    name: 'Avg price',
    initialValue: { sum: 0, count: 0 },
    reducer: (acc: { sum: number; count: number }, value: number) => ({
      sum: acc.sum + value,
      count: acc.count + 1,
    }),
    done: (acc: { sum: number; count: number }) =>
      acc.count ? acc.sum / acc.count : null,
  },
};

/**
 * A collapsed region, a collapsed country inside it (collapsed and hidden),
 * and a collapsed country inside an expanded region.
 */
export const complexGroupRowsState: DataSourcePropGroupRowsStateObject<string> =
  {
    expandedRows: true,
    collapsedRows: [['Asia'], ['Asia', 'Japan'], ['Americas', 'USA']],
  };

// wide enough for the label of the third group level, which is indented
export const complexGroupColumn = { defaultWidth: 210 };

import { getSortValueGetter } from './getSortValueGetter';

type Row = { name: string; age: number };

describe('getSortValueGetter', () => {
  const valueGetter = ({ data, field }: { data: Row; field?: keyof Row }) =>
    `${field}:${data[field!]}`;

  test('calls the value getter with the data item and the field', () => {
    const row = { name: 'Bob', age: 30 };

    expect(getSortValueGetter<Row>(valueGetter, 'age')(row)).toBe('age:30');
    expect(getSortValueGetter<Row>(valueGetter, 'name')(row)).toBe('name:Bob');
    expect(getSortValueGetter<Row>(({ data }) => data.age * 2)(row)).toBe(60);
  });

  test('gives the same function for the same value getter and field', () => {
    expect(getSortValueGetter<Row>(valueGetter, 'age')).toBe(
      getSortValueGetter<Row>(valueGetter, 'age'),
    );
    expect(getSortValueGetter<Row>(valueGetter)).toBe(
      getSortValueGetter<Row>(valueGetter),
    );
  });

  test('gives another function for another value getter or field', () => {
    const other = ({ data }: { data: Row }) => data.age;

    expect(getSortValueGetter<Row>(valueGetter, 'age')).not.toBe(
      getSortValueGetter<Row>(valueGetter, 'name'),
    );
    expect(getSortValueGetter<Row>(valueGetter, 'age')).not.toBe(
      getSortValueGetter<Row>(valueGetter),
    );
    expect(getSortValueGetter<Row>(valueGetter, 'age')).not.toBe(
      getSortValueGetter<Row>(other, 'age'),
    );
  });
});

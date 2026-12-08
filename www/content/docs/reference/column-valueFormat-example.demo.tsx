import { InfiniteTable, DataSource } from '@infinite-table/infinite-react';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-react';
import * as React from 'react';

type Developer = {
  id: number;
  firstName: string;
  lastName: string;
  country: string;
  city: string;
  currency: string;
  preferredLanguage: string;
  stack: string;
  canDesign: 'yes' | 'no';
  hobby: string;
  salary: number;
  age: number;
};

const dataSource = () => {
  return fetch(process.env.NEXT_PUBLIC_BASE_URL + '/developers1k')
    .then((r) => r.json())
    .then((data: Developer[]) => data);
};

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName' },
  salary: {
    field: 'salary',
    type: 'number',
    // the options of Intl.NumberFormat
    valueFormat: {
      number: { style: 'currency', currency: 'USD', maximumFractionDigits: 0 },
    },
  },
  age: {
    field: 'age',
    type: 'number',
    valueFormat: {
      number: { style: 'unit', unit: 'year', unitDisplay: 'long' },
    },
  },
  canDesign: {
    field: 'canDesign',
    header: 'Can Design',
    // a function, for what Intl options can't say
    valueFormat: ({ value }) => (value === 'yes' ? 'Yes' : 'No'),
  },
};

const locales = ['en-US', 'de-DE', 'fr-FR', 'ja-JP'];

const toolbarStyle: React.CSSProperties = {
  color: 'var(--infinite-cell-color)',
  padding: 10,
  display: 'flex',
  alignItems: 'center',
  gap: 8,
};

export default function ColumnValueFormatExample() {
  const [locale, setLocale] = React.useState(locales[0]);

  return (
    <>
      <label style={toolbarStyle}>
        Locale
        <select
          value={locale}
          onChange={(event) => setLocale(event.target.value)}
        >
          {locales.map((name) => (
            <option key={name} value={name}>
              {name}
            </option>
          ))}
        </select>
      </label>
      <DataSource<Developer> primaryKey="id" data={dataSource}>
        <InfiniteTable<Developer>
          debugId="column-valueFormat-example"
          columns={columns}
          locale={locale}
          columnDefaultWidth={200}
        />
      </DataSource>
    </>
  );
}

import * as React from 'react';

import {
  InfiniteTable,
  InfiniteTablePropColumns,
  DataSource,
} from '@infinite-table/infinite-react';

import { Employee, makeEmployees } from './data';

const data = makeEmployees(1000);

const columns: InfiniteTablePropColumns<Employee> = {
  id: { field: 'id', type: 'number', defaultWidth: 80 },
  firstName: { field: 'firstName', header: 'First name' },
  lastName: { field: 'lastName', header: 'Last name' },
  department: { field: 'department' },
  team: { field: 'team' },
  country: { field: 'country' },
  city: { field: 'city' },
  street: { field: 'street', defaultWidth: 180 },
  email: { field: 'email', defaultWidth: 260 },
  phone: { field: 'phone', defaultWidth: 160 },
  salary: { field: 'salary', type: 'number' },
  age: { field: 'age', type: 'number' },
  startYear: { field: 'startYear', type: 'number', header: 'Start year' },
};

const pinning = { id: 'start', salary: 'end' } as const;

const domProps = {
  style: { height: '80vh', margin: 10 },
};

export default function App() {
  return (
    <React.StrictMode>
      <p style={{ margin: 10 }}>
        <button>Before the grid</button> - Tab into the header, then: arrows,
        Home / End, Enter to sort, Alt+ArrowDown for the column menu, Tab to
        the filter editors, ArrowDown into the body.
      </p>
      <DataSource<Employee>
        data={data}
        primaryKey="id"
        defaultFilterValue={[]}
      >
        <InfiniteTable<Employee>
          domProps={domProps}
          columns={columns}
          columnDefaultWidth={140}
          defaultColumnPinning={pinning}
        />
      </DataSource>
      <p style={{ margin: 10 }}>
        <button>After the grid</button>
      </p>
    </React.StrictMode>
  );
}

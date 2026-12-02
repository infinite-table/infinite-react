import * as React from 'react';

import {
  InfiniteTable,
  InfiniteTablePropColumns,
  InfiniteTablePropColumnGroups,
  DataSource,
} from '@infinite-table/infinite-react';

import { Employee, makeEmployees } from './data';

const data = makeEmployees(1000);

/*
 * | id |       Person          |              Work                 |            Address              |      Contact      | salary |
 * |    |-----------------------|-----------------------------------|---------------------------------|                   |        |
 * |    | first name| last name |   Org             | Stats         |   Location       | street       |                   |        |
 * |    |           |           |-------------------|---------------|------------------|              |                   |        |
 * |    |           |           | department | team | age | start   | country | city   |              | email   | phone   |        |
 */
const columnGroups: InfiniteTablePropColumnGroups = {
  person: { header: 'Person' },
  work: { header: 'Work' },
  org: { header: 'Org', columnGroup: 'work' },
  stats: { header: 'Stats', columnGroup: 'work' },
  address: { header: 'Address' },
  location: { header: 'Location', columnGroup: 'address' },
  contact: { header: 'Contact' },
};

const columns: InfiniteTablePropColumns<Employee> = {
  id: { field: 'id', type: 'number', defaultWidth: 80 },
  firstName: { field: 'firstName', header: 'First name', columnGroup: 'person' },
  lastName: { field: 'lastName', header: 'Last name', columnGroup: 'person' },
  department: { field: 'department', columnGroup: 'org' },
  team: { field: 'team', columnGroup: 'org' },
  age: { field: 'age', type: 'number', columnGroup: 'stats' },
  startYear: {
    field: 'startYear',
    type: 'number',
    header: 'Start year',
    columnGroup: 'stats',
  },
  country: { field: 'country', columnGroup: 'location' },
  city: { field: 'city', columnGroup: 'location' },
  street: { field: 'street', defaultWidth: 180, columnGroup: 'address' },
  email: { field: 'email', defaultWidth: 260, columnGroup: 'contact' },
  phone: { field: 'phone', defaultWidth: 160, columnGroup: 'contact' },
  salary: { field: 'salary', type: 'number' },
};

const pinning = { id: 'start', salary: 'end' } as const;

const domProps = {
  style: { height: '80vh', margin: 10 },
};

export default function App() {
  const [showFilters, setShowFilters] = React.useState(true);
  return (
    <React.StrictMode>
      <p style={{ margin: 10 }}>
        <button>Before the grid</button>{' '}
        <label>
          <input
            type="checkbox"
            checked={showFilters}
            onChange={(e) => setShowFilters(e.target.checked)}
          />{' '}
          show column filters
        </label>{' '}
        - Tab into the header: ArrowUp / ArrowDown move between the group rows,
        ArrowLeft / ArrowRight along a row.
      </p>
      <DataSource<Employee>
        data={data}
        primaryKey="id"
        defaultFilterValue={[]}
      >
        <InfiniteTable<Employee>
          domProps={domProps}
          columns={columns}
          columnGroups={columnGroups}
          columnDefaultWidth={140}
          defaultColumnPinning={pinning}
          showColumnFilters={showFilters}
        />
      </DataSource>
      <p style={{ margin: 10 }}>
        <button>After the grid</button>
      </p>
    </React.StrictMode>
  );
}

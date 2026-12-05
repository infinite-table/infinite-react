import type {
  InfiniteTableColumn,
  InfiniteTableColumnGroup,
} from '@infinite-table/infinite-react';

export type Person = {
  id: number;
  firstName: string;
  lastName: string;
  age: number;
  streetNo: number;
  streetName: string;
  city: string;
  country: string;
};

export const people: Person[] = [
  {
    id: 1,
    firstName: 'Ana',
    lastName: 'Popescu',
    age: 31,
    streetNo: 12,
    streetName: 'Main St',
    city: 'Cluj',
    country: 'Romania',
  },
  {
    id: 2,
    firstName: 'Bob',
    lastName: 'Smith',
    age: 45,
    streetNo: 7,
    streetName: 'High St',
    city: 'Leeds',
    country: 'UK',
  },
];

// uneven depth: personal > names (2 levels), address > street > streetDetail
// (3 levels); `names` and `personal` are split by `id`
export const groupColumns: Record<string, InfiniteTableColumn<Person>> = {
  firstName: { field: 'firstName', header: 'First name', columnGroup: 'names' },
  id: { field: 'id', header: 'Id' },
  lastName: { field: 'lastName', header: 'Last name', columnGroup: 'names' },
  age: { field: 'age', header: 'Age', columnGroup: 'personal' },
  streetNo: {
    field: 'streetNo',
    header: 'No',
    columnGroup: 'streetDetail',
  },
  streetName: {
    field: 'streetName',
    header: 'Street name',
    columnGroup: 'streetDetail',
  },
  city: { field: 'city', header: 'City', columnGroup: 'address' },
  country: { field: 'country', header: 'Country', columnGroup: 'address' },
};

export const columnGroups: Record<string, InfiniteTableColumnGroup> = {
  personal: { header: 'Personal' },
  names: { header: 'Names', columnGroup: 'personal' },
  address: { header: 'Address' },
  street: { header: 'Street', columnGroup: 'address' },
  streetDetail: { header: 'Street detail', columnGroup: 'street' },
};

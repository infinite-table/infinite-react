import type {
  InfiniteTableColumn,
  InfiniteTableColumnGroup,
  InfiniteTablePropColumnPinning,
} from '@infinite-table/infinite-react';

import type { Person } from './column-groups.data';

export { people, type Person } from './column-groups.data';

// `all` has columns pinned at the start, unpinned ones and one pinned at the
// end; `person` crosses the start boundary, `place` the end boundary
export const pinnedGroupColumns: Record<string, InfiniteTableColumn<Person>> = {
  id: { field: 'id', header: 'Id', columnGroup: 'person' },
  firstName: {
    field: 'firstName',
    header: 'First name',
    columnGroup: 'person',
  },
  lastName: { field: 'lastName', header: 'Last name', columnGroup: 'person' },
  age: { field: 'age', header: 'Age', columnGroup: 'all' },
  city: { field: 'city', header: 'City', columnGroup: 'place' },
  streetName: {
    field: 'streetName',
    header: 'Street name',
    columnGroup: 'place',
  },
  country: { field: 'country', header: 'Country', columnGroup: 'place' },
};

export const pinnedColumnGroups: Record<string, InfiniteTableColumnGroup> = {
  all: { header: 'All' },
  person: { header: 'Person', columnGroup: 'all' },
  place: { header: 'Place', columnGroup: 'all' },
};

export const columnPinning: InfiniteTablePropColumnPinning = {
  id: 'start',
  firstName: 'start',
  country: 'end',
};

// Snippets shown on handling-dates.page.md, one `#region` per code block.
// Type-checked against the library source (`npm run tsc:content`).
import * as React from 'react';
import type { InfiniteTableColumn } from '@infinite-table/infinite-react';

{
  //#region render-value
  const renderValue = ({ value }: { value: Date }) => {
    return <b>{value.toISOString().split('T')[0]}</b>;
  };
  //#endregion
}

{
  type Developer = { id: number; birthDate: Date; hiredOn: string };
  //#region value-format
  const columns: Record<string, InfiniteTableColumn<Developer>> = {
    birthDate: {
      field: 'birthDate',
      type: 'date',
      // 5 Jan 1990 in 'en-GB', Jan 5, 1990 in 'en-US'
      valueFormat: { date: { dateStyle: 'medium' } },
    },
    hiredOn: {
      field: 'hiredOn',
      // '2021-03-15' strings: read as dates, sorted as text
      dataType: 'date',
      sortType: 'string',
      valueFormat: {
        date: { year: 'numeric', month: 'long' },
        locale: 'en-US',
      },
    },
  };
  //#endregion
}

{
  //#region using-date-strings
  const sortTypes = {
    mydatestring: (a: string, b: string) => {
      // use your preferred date parsing library
      // to turn a string into date and then compare the two values
      return new Date(a).getTime() - new Date(b).getTime();
    },
  };
  //#endregion
}

export {};

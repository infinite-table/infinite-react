// Snippets shown in the "TypeScript Types" section of index.page.md, one
// `#region` per code block. Type-checked against the library source
// (`npm run tsc:content`).
import { InfiniteTable, DataSource } from '@infinite-table/infinite-react';
import type {
  InfiniteTablePropColumns,
  InfiniteTableProps,
  DataSourceProps,
} from '@infinite-table/infinite-react';

//#region generic-components
type Developer = {
  id: number;

  firstName: string;
  lastName: string;

  currency: string;
  salary: number;
};

const App = () => {
  return (
    <DataSource<Developer> data={data} primaryKey="id">
      <InfiniteTable<Developer> columns={columns} />
    </DataSource>
  );
};
//#endregion

declare const data: Developer[];
declare const columns: InfiniteTablePropColumns<Developer>;

//#region props-by-name
type ColumnSizing = InfiniteTableProps<Developer>['columnSizing'];
type Data = DataSourceProps<Developer>['data'];
//#endregion

export { App };
export type { ColumnSizing, Data };

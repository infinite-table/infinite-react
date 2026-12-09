// Shown on index.page.md. Type-checked against the library source
// (`npm run tsc:content`).
import {
  DataSource,
  InfiniteTable,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

type Person = { id: number; firstName: string };

declare const data: Person[];
declare const columns: InfiniteTablePropColumns<Person>;

//#region grid-size
// outside of the component, so it's the same object on every render
// #highlight
const domProps = { style: { height: '100%' } };

export function People() {
  return (
    <div style={{ height: '80vh' }}>
      <DataSource<Person> data={data} primaryKey="id">
        {/* #highlight */}
        <InfiniteTable<Person> columns={columns} domProps={domProps} />
      </DataSource>
    </div>
  );
}
//#endregion

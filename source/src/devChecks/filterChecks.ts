import { devWarning } from './devWarning';

/**
 * FILTER001: an item of the `filterValue` with a filter type that isn't in
 * the `filterTypes`, or with an operator that its filter type doesn't have.
 * The item is skipped (defaultFilterFunction.ts): the rows aren't filtered by
 * it, and a `data` function that filters on the server doesn't get it.
 *
 * The operator is only checked where the rows are filtered in the browser: a
 * server can know operators that the filter types don't have.
 */

type FilterValueItem = {
  field?: unknown;
  id?: unknown;
  filter: { type: string; operator: string };
};

const describe = (item: FilterValueItem) =>
  item.id !== undefined
    ? `the column "${String(item.id)}"`
    : `"${String(item.field)}"`;

const list = (names: string[]) => names.map((name) => `"${name}"`).join(', ');

export function warnAboutUnknownFilterType(
  item: FilterValueItem,
  filterTypes: object,
) {
  const { type } = item.filter;
  devWarning({
    code: 'FILTER001',
    message: `the "filterValue" of the DataSource has a filter for ${describe(
      item,
    )} with the type "${type}", which isn't one of the "filterTypes" (${list(
      Object.keys(filterTypes),
    )}), so the filter is ignored.
Use one of them, or add "${type}" to the "filterTypes" of the DataSource.`,
    about: `type:${type}`,
  });
}

export function warnAboutUnknownFilterOperator(
  item: FilterValueItem,
  operators: { name: string }[],
) {
  const { type, operator } = item.filter;
  devWarning({
    code: 'FILTER001',
    message: `the "filterValue" of the DataSource has a filter for ${describe(
      item,
    )} with the operator "${operator}", which the filter type "${type}" doesn't have, so the filter is ignored.
The operators of "${type}" are ${list(
      operators.map((operator) => operator.name),
    )}. Use one of them, or add "${operator}" to the operators of "${type}" in the "filterTypes" of the DataSource.`,
    about: `operator:${type}:${operator}`,
  });
}

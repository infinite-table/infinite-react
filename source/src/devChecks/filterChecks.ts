import { devWarning } from './devWarning';

/**
 * FILTER001: an item of the `filterValue` with a filter type that isn't in
 * the `filterTypes`, or with an operator that its filter type doesn't have.
 *
 * Reported only where the DataSource itself drops the item:
 * - 'browser': the built-in filtering, without a `filterFunction` or a
 *   `treeFilterFunction` (state/reducer.ts). It skips the item.
 * - 'server': the `filterValue` that the `data` function gets
 *   (privateHooks/loadDataShared.ts). The item is left out of it. Only the
 *   type is checked: a server can know operators that the filter types don't
 *   have.
 *
 * A filter function of the user gets every item and can handle them itself,
 * so it isn't reported then, nor when it calls `defaultFilterFunction`.
 */

type FilterValueItem = {
  field?: unknown;
  id?: unknown;
  disabled?: boolean;
  filter: { type: string; operator: string; value: unknown };
};

type FilterTypes = Record<
  string,
  { emptyValues?: unknown[]; operators: { name: string }[] } | undefined
>;

const describe = (item: FilterValueItem) =>
  item.id !== undefined
    ? `the column "${String(item.id)}"`
    : `"${String(item.field)}"`;

const list = (names: string[]) => names.map((name) => `"${name}"`).join(', ');

export function checkFilterValue(
  filterValue: readonly FilterValueItem[] | null | undefined,
  filterTypes: object,
  where: 'browser' | 'server',
) {
  if (!filterValue) {
    return;
  }
  const types = filterTypes as FilterTypes;
  for (const item of filterValue) {
    // a disabled filter does nothing anyway
    if (!item || !item.filter || item.disabled) {
      continue;
    }
    const filterType = types[item.filter.type];
    if (!filterType) {
      warnAboutUnknownFilterType(item, filterTypes, where);
      continue;
    }
    if (
      where === 'browser' &&
      // an empty value filters nothing yet
      !filterType.emptyValues?.includes(item.filter.value) &&
      !filterType.operators.some(
        (operator) => operator.name === item.filter.operator,
      )
    ) {
      warnAboutUnknownFilterOperator(item, filterType.operators);
    }
  }
}

function warnAboutUnknownFilterType(
  item: FilterValueItem,
  filterTypes: object,
  where: 'browser' | 'server',
) {
  const { type } = item.filter;
  devWarning({
    code: 'FILTER001',
    message: `the "filterValue" of the DataSource has a filter for ${describe(
      item,
    )} with the type "${type}", which isn't one of the "filterTypes" (${list(
      Object.keys(filterTypes),
    )}), so ${
      where === 'server'
        ? 'the filter is left out of the "filterValue" that the "data" function gets'
        : 'the filter is ignored'
    }.
Use one of them, or add "${type}" to the "filterTypes" of the DataSource.`,
    about: `type:${type}`,
  });
}

function warnAboutUnknownFilterOperator(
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

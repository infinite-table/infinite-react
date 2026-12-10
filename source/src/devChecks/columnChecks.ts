/**
 * The checks of the columns:
 * - COL001: the `field` of a column isn't a property of the rows (a typo);
 * - COL002: `columns` is a new object every time the component renders;
 * - COL003: a column has nothing to show.
 */
import { DEV_HINTS } from './devHints';
import { devWarning } from './devWarning';
import { now as getNow } from '../utils/now';

type AnyColumn = Record<string, any>;

/** generated columns: the group columns, and the pivot columns */
const isGenerated = (column: AnyColumn) =>
  !!column.groupByForColumn || !!column.pivotColumn;

const RENDERERS = [
  'render',
  'renderValue',
  'renderGroupValue',
  'renderLeafValue',
  'renderSelectionCheckBox',
  'renderRowDetailIcon',
  'renderTreeIcon',
  'renderTreeIconForParentNode',
  'renderTreeIconForLeafNode',
  'renderGroupIcon',
];

const checkedForContent = /* @__PURE__ */ new WeakMap<object, true>();

/**
 * COL003: a column with no field, no valueGetter and nothing that renders: its
 * cells are empty. The types allow it (`field` and `valueGetter` are both
 * optional), and nothing else says so. Run on the computed columns, which
 * have what their column type gives them.
 */
export function checkColumnsHaveContent(
  columns: object,
  computedColumns: Map<string, AnyColumn>,
  debugId: string | undefined,
) {
  if (checkedForContent.has(columns)) {
    return;
  }
  checkedForContent.set(columns, true);

  computedColumns.forEach((column, id) => {
    // a column with a look of its own is often there for it: a spacer
    const own = (columns as Record<string, AnyColumn | undefined>)[id];
    if (own?.style != null || own?.className != null) {
      return;
    }
    if (
      isGenerated(column) ||
      column.field != null ||
      column.valueGetter != null ||
      typeof column.valueFormat === 'function' ||
      column.components?.ColumnCell != null ||
      RENDERERS.some((name) => column[name])
    ) {
      return;
    }
    devWarning({
      code: 'COL003',
      message: `the column "${id}" has nothing to show: no "field", "valueGetter", "renderValue" or "render", so its cells are empty.
Give it the "field" of the rows it shows, or a "valueGetter" or "renderValue" that computes what to show.`,
      about: id,
      debugId,
    });
  });
}

/** how many rows COL001 looks at */
const SAMPLE_SIZE = 50;

const judgedColumns = /* @__PURE__ */ new WeakMap<object, Set<string>>();

/**
 * COL001: a column shows a `field` that none of the first rows has, not even
 * with an empty value, and that looks like a property they have, misspelled
 * (`firstname` for `firstName`). A field that looks like none of them isn't
 * reported: the rows can get it later, from updates.
 *
 * It reads the first rows of the data (not the rows on screen, which can be
 * group rows, or the few nodes of a collapsed tree), and judges each column
 * once for each `columns` object, as soon as there are rows. In a tree only
 * the leaf nodes count: the parent nodes often don't have the fields of their
 * children. Not for lazy loading, where the data has what the server sent
 * (groups, batches), not the rows.
 */
export function checkColumnFields(params: {
  columns: object;
  computedColumns: Map<string, AnyColumn>;
  /** the data of the DataSource, as it was given (`originalDataArray`) */
  data: readonly unknown[];
  /** for a tree: where the children of a node are */
  nodesKey: string | undefined;
  lazyLoad: unknown;
  debugId: string | undefined;
}) {
  const { columns, computedColumns, data, nodesKey, lazyLoad, debugId } =
    params;
  if (lazyLoad) {
    return;
  }

  let judged = judgedColumns.get(columns);
  if (judged && judged.size >= computedColumns.size) {
    return;
  }

  const rows: object[] = [];
  const collect = (items: readonly unknown[]) => {
    for (let i = 0; i < items.length && rows.length < SAMPLE_SIZE; i++) {
      const item = items[i];
      if (item == null || typeof item !== 'object') {
        continue;
      }
      const children = nodesKey
        ? (item as Record<string, unknown>)[nodesKey]
        : undefined;
      if (Array.isArray(children)) {
        collect(children);
      } else {
        rows.push(item);
      }
    }
  };
  collect(data);
  if (!rows.length) {
    return;
  }

  if (!judged) {
    judged = new Set();
    judgedColumns.set(columns, judged);
  }

  computedColumns.forEach((column, id) => {
    if (judged!.has(id)) {
      return;
    }
    judged!.add(id);

    const { field } = column;
    if (
      field == null ||
      isGenerated(column) ||
      column.valueGetter ||
      column.render ||
      column.renderValue
    ) {
      return;
    }
    if (rows.some((row) => field in row)) {
      return;
    }
    const meant = closestName(String(field), propertiesOf(rows));
    if (meant === null) {
      return;
    }
    devWarning({
      code: 'COL001',
      message: `the column "${id}" shows the field "${String(
        field,
      )}", which none of the first ${
        rows.length
      } rows has, so its cells are empty. Did you mean "${meant}"? Field names are case-sensitive.`,
      about: `${id}:${String(field)}`,
      debugId,
    });
  });
}

function propertiesOf(rows: object[]) {
  const names = new Set<string>();
  rows.forEach((row) => Object.keys(row).forEach((name) => names.add(name)));
  return names;
}

const normalize = (name: string) => name.toLowerCase().replace(/[_\-\s]/g, '');

/**
 * The property that the field is most likely a misspelling of: the same name
 * in another case or with other separators, or one or two letters away.
 */
function closestName(field: string, names: Set<string>): string | null {
  const wanted = normalize(field);
  let best: string | null = null;
  let bestDistance = Infinity;
  for (const name of names) {
    const distance = normalize(name) === wanted ? 0 : editDistance(name, field);
    if (distance < bestDistance) {
      best = name;
      bestDistance = distance;
    }
  }
  // short names are too easily close to one another
  const allowed = field.length < 4 ? 0 : field.length < 8 ? 1 : 2;
  return bestDistance <= allowed ? best : null;
}

/**
 * The number of letters to add, remove or change to go from `a` to `b`, two
 * neighbours swapped counting as one (`nmae` and `name`: 1).
 */
function editDistance(a: string, b: string) {
  const d: number[][] = [];
  for (let i = 0; i <= a.length; i++) {
    d[i] = [i];
  }
  for (let j = 1; j <= b.length; j++) {
    d[0][j] = j;
  }
  for (let i = 1; i <= a.length; i++) {
    for (let j = 1; j <= b.length; j++) {
      const cost = a[i - 1] === b[j - 1] ? 0 : 1;
      d[i][j] = Math.min(
        d[i - 1][j] + 1,
        d[i][j - 1] + 1,
        d[i - 1][j - 1] + cost,
      );
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        d[i][j] = Math.min(d[i][j], d[i - 2][j - 2] + 1);
      }
    }
  }
  return d[a.length][b.length];
}

/** like DS001: 10 times in 200 ms */
const CHURN_COUNT = 10;
const CHURN_TIME = 200;

const columnsOfGrids = /* @__PURE__ */ new WeakMap<
  object,
  { columns: object; times: number[] }
>();

/**
 * COL002: `columns` is a new object every time the component renders, and it
 * renders very often: the grid computes its columns again each time. Called
 * on every render of a grid (React) or every change of `columns` (Vue), with
 * an object that stands for the grid.
 */
export function checkColumnsChurn(
  grid: object,
  columns: object | undefined,
  debugId: string | undefined,
) {
  if (!columns) {
    return;
  }
  const entry = columnsOfGrids.get(grid);
  if (!entry) {
    columnsOfGrids.set(grid, { columns, times: [] });
    return;
  }
  if (entry.columns === columns) {
    return;
  }
  entry.columns = columns;

  const now = getNow();
  entry.times.push(now);
  if (entry.times.length > CHURN_COUNT) {
    entry.times.shift();
  }
  if (entry.times.length === CHURN_COUNT && now - entry.times[0] < CHURN_TIME) {
    devWarning({
      code: 'COL002',
      // rounded: now() has fractions of a millisecond
      message: `"columns" was a new object ${CHURN_COUNT} times in ${Math.round(
        now - entry.times[0],
      )} ms: the grid computes its columns again every time.
${DEV_HINTS.keepTheSame('the columns')}`,
      about: grid,
      debugId,
    });
  }
}

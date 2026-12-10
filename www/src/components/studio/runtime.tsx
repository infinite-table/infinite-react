'use client';

/*
 * The live preview: a GridSpec as the props of <DataSource> and
 * <InfiniteTable>. It mirrors the code generator (codegen/model.ts): what
 * the preview shows is what the exported code does.
 */

import {
  DataSource,
  type DataSourceGroupBy,
  type DataSourcePropAggregationReducers,
  GroupRowsState,
  InfiniteTable,
  type InfiniteTableColumn,
  type InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';
import * as React from 'react';

import { themeClassNames } from './codegen/model';
import { formatterFor, valueFormatFor } from './format';
import { type GridSpec, visibleColumns } from './spec';
import { fetchRows } from './tdgp';

type Row = Record<string, unknown>;

const LICENSE_KEY = process.env.NEXT_PUBLIC_INFINITE_LICENSE_KEY;

const add = (total: number, value: unknown) =>
  total + (typeof value === 'number' ? value : 0);
// an average counts only the rows that have a value
type Average = { sum: number; count: number };
const addToAverage = (average: Average, value: unknown) =>
  typeof value === 'number'
    ? { sum: average.sum + value, count: average.count + 1 }
    : average;
const averageOf = (average: Average) =>
  average.count ? average.sum / average.count : null;
const min = (current: number | null, value: unknown) =>
  typeof value !== 'number'
    ? current
    : current == null
    ? value
    : Math.min(current, value);
const max = (current: number | null, value: unknown) =>
  typeof value !== 'number'
    ? current
    : current == null
    ? value
    : Math.max(current, value);

function reducers(
  spec: GridSpec,
): DataSourcePropAggregationReducers<Row> | undefined {
  const result: DataSourcePropAggregationReducers<Row> = {};
  for (const column of spec.columns) {
    const { aggregation, field } = column;
    if (!aggregation || (aggregation !== 'count' && column.type !== 'number'))
      continue;
    switch (aggregation) {
      case 'sum':
        result[field] = { field, initialValue: 0, reducer: add };
        break;
      case 'avg':
        result[field] = {
          field,
          initialValue: () => ({ sum: 0, count: 0 }),
          reducer: addToAverage,
          done: averageOf,
        };
        break;
      case 'min':
        result[field] = { field, initialValue: null, reducer: min };
        break;
      case 'max':
        result[field] = { field, initialValue: null, reducer: max };
        break;
      case 'count':
        result[field] = {
          field,
          initialValue: 0,
          reducer: (count: number) => count + 1,
        };
        break;
    }
  }
  return Object.keys(result).length ? result : undefined;
}

function columnsOf(spec: GridSpec): InfiniteTablePropColumns<Row> {
  const { features } = spec;
  const grouped = features.grouping.groupBy.length > 0;
  const checkbox =
    features.selection.mode === 'multi-row' && features.selection.checkbox;
  const firstVisible = visibleColumns(spec).find(
    (column) =>
      !(
        grouped &&
        features.grouping.hideGroupedColumns &&
        features.grouping.groupBy.includes(column.field)
      ),
  );
  const columns: InfiniteTablePropColumns<Row> = {};
  for (const column of spec.columns) {
    const result: InfiniteTableColumn<Row> = {
      field: column.field,
      header: column.header,
    };
    if (column.type === 'number') result.type = 'number';
    if (column.flex) result.defaultFlex = column.flex;
    else if (column.width) result.defaultWidth = column.width;
    if (column.align && column.align !== 'start') result.align = column.align;
    const valueFormat = valueFormatFor(column.format);
    const format = valueFormat ? null : formatterFor(column.format);
    if (valueFormat) result.valueFormat = valueFormat;
    else if (format) result.valueFormat = ({ value }) => format(value);
    if (
      features.filtering.enabled &&
      (column.filterable === false ||
        column.type === 'boolean' ||
        column.type === 'date')
    ) {
      result.defaultFilterable = false;
    }
    if (features.editing.enabled && column.field === spec.primaryKey) {
      result.defaultEditable = false;
    }
    if (checkbox && !grouped && column === firstVisible) {
      result.renderSelectionCheckBox = true;
    }
    columns[column.field] = result;
  }
  return columns;
}

/**
 * The parts of a spec that the grid reads only when it mounts (the default*
 * props): the preview mounts a new grid when they change.
 */
function mountKey(spec: GridSpec) {
  return JSON.stringify({
    data: spec.data.kind === 'tdgp' ? spec.data : spec.data.name,
    rows: spec.data.kind === 'inline' ? spec.data.rows.length : 0,
    primaryKey: spec.primaryKey,
    columns: spec.columns.map((column) => [
      column.field,
      column.visible,
      column.pinned,
      column.width,
      column.flex,
    ]),
    features: spec.features,
  });
}

type RowsState =
  | { status: 'loading' }
  | { status: 'error'; message: string }
  | { status: 'ready'; rows: Row[] };

const rowsCache = new Map<string, Promise<Row[]>>();

/** the rows of a spec's data: pasted ones, or loaded (once) from a TDGP server */
export function useSpecRows(spec: GridSpec): RowsState {
  const { data } = spec;
  const cacheKey =
    data.kind === 'tdgp' ? `${data.url}|${data.dataset}|${data.limit}` : null;
  const [state, setState] = React.useState<RowsState>({ status: 'loading' });

  React.useEffect(() => {
    if (data.kind !== 'tdgp' || !cacheKey) return;
    let cancelled = false;
    let request = rowsCache.get(cacheKey);
    if (!request) {
      request = fetchRows(data.url, data.dataset, data.limit);
      rowsCache.set(cacheKey, request);
      request.catch(() => rowsCache.delete(cacheKey));
    }
    setState({ status: 'loading' });
    request.then(
      (rows) => !cancelled && setState({ status: 'ready', rows }),
      (error: Error) =>
        !cancelled && setState({ status: 'error', message: error.message }),
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cacheKey]);

  if (data.kind === 'inline') {
    return { status: 'ready', rows: data.rows };
  }
  return state;
}

export function GridPreview(props: {
  spec: GridSpec;
  rows: Row[];
  style?: React.CSSProperties;
}) {
  const { spec, rows } = props;
  const { features } = spec;
  const grouped = features.grouping.groupBy.length > 0;

  const gridProps = React.useMemo(() => {
    const sortInfo = !features.sorting.enabled
      ? undefined
      : features.sorting.multiple
      ? features.sorting.initial
      : features.sorting.initial[0];
    const groupBy: DataSourceGroupBy<Row>[] = features.grouping.groupBy.map(
      (field) => ({ field }),
    );
    const hidden = spec.columns.filter((column) => !column.visible);
    const pinned = spec.columns.filter((column) => column.pinned);
    return {
      columns: columnsOf(spec),
      sortInfo,
      groupBy: grouped ? groupBy : undefined,
      reducers: grouped ? reducers(spec) : undefined,
      groupRowsState:
        grouped && features.grouping.collapsed
          ? new GroupRowsState({ expandedRows: [], collapsedRows: true })
          : undefined,
      columnVisibility: hidden.length
        ? Object.fromEntries(
            hidden.map((column) => [column.field, false as const]),
          )
        : undefined,
      columnPinning: pinned.length
        ? Object.fromEntries(
            pinned.map((column) => [column.field, column.pinned!]),
          )
        : undefined,
    };
  }, [spec, features, grouped]);

  const selectionMode =
    features.selection.mode === 'none' ? undefined : features.selection.mode;
  const varsStyle = Object.fromEntries(
    Object.entries(spec.theme.vars).filter(([, value]) => value.trim() !== ''),
  ) as React.CSSProperties;

  return (
    <div
      className={`studio-preview__grid ${themeClassNames(spec)}`}
      style={{ ...varsStyle, ...props.style }}
    >
      <DataSource<Row>
        key={mountKey(spec)}
        data={rows}
        primaryKey={spec.primaryKey}
        defaultSortInfo={gridProps.sortInfo}
        defaultFilterValue={features.filtering.enabled ? [] : undefined}
        defaultGroupBy={gridProps.groupBy}
        defaultGroupRowsState={gridProps.groupRowsState}
        aggregationReducers={gridProps.reducers}
        {...(selectionMode === 'multi-row'
          ? {
              selectionMode,
              defaultRowSelection: {
                selectedRows: [],
                defaultSelection: false,
              },
            }
          : selectionMode
          ? { selectionMode }
          : {})}
      >
        <InfiniteTable<Row>
          columns={gridProps.columns}
          columnDefaultWidth={features.columnDefaultWidth}
          columnDefaultSortable={features.sorting.enabled ? undefined : false}
          groupRenderStrategy={
            grouped ? features.grouping.renderStrategy : undefined
          }
          hideColumnWhenGrouped={
            grouped && features.grouping.hideGroupedColumns ? true : undefined
          }
          groupColumn={
            grouped &&
            features.selection.mode === 'multi-row' &&
            features.selection.checkbox
              ? { renderSelectionCheckBox: true, defaultWidth: 240 }
              : undefined
          }
          columnDefaultEditable={features.editing.enabled ? true : undefined}
          keyboardNavigation={
            features.keyboardNavigation === 'none'
              ? false
              : features.keyboardNavigation
          }
          defaultColumnVisibility={gridProps.columnVisibility}
          defaultColumnPinning={gridProps.columnPinning}
          domProps={PREVIEW_DOM_PROPS}
          licenseKey={LICENSE_KEY}
        />
      </DataSource>
    </div>
  );
}

const PREVIEW_DOM_PROPS = { style: { height: '100%' } };

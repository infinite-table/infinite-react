'use client';

import * as React from 'react';

import { Field, NumberInput, Select } from './controls';
import { CURRENCIES } from './format';
import {
  AGGREGATIONS,
  type Aggregation,
  type ColumnFormat,
  type ColumnSpec,
  type ColumnType,
  type GridSpec,
} from './spec';

type FormatKind = ColumnFormat['kind'];

const FORMAT_OPTIONS: Record<ColumnType, { id: FormatKind; label: string }[]> =
  {
    number: [
      { id: 'none', label: 'As is' },
      { id: 'number', label: 'Number' },
      { id: 'currency', label: 'Currency' },
      { id: 'percent', label: 'Percent' },
    ],
    date: [
      { id: 'none', label: 'As is' },
      { id: 'date', label: 'Date' },
    ],
    boolean: [
      { id: 'none', label: 'As is' },
      { id: 'boolean', label: 'Yes / No' },
    ],
    string: [{ id: 'none', label: 'As is' }],
  };

function formatOfKind(kind: FormatKind): ColumnFormat {
  switch (kind) {
    case 'number':
      return { kind, decimals: 2 };
    case 'currency':
      return { kind, currency: 'USD' };
    case 'percent':
      return { kind, from: 'percent', decimals: 1 };
    case 'date':
      return { kind, style: 'medium' };
    case 'boolean':
      return { kind, yes: 'Yes', no: 'No' };
    default:
      return { kind: 'none' };
  }
}

function FormatEditor(props: {
  column: ColumnSpec;
  onChange: (format: ColumnFormat) => void;
}) {
  const { format } = props.column;
  return (
    <>
      <Field label="Format">
        <Select
          value={format.kind}
          options={FORMAT_OPTIONS[props.column.type]}
          onChange={(kind) => props.onChange(formatOfKind(kind))}
        />
      </Field>
      {format.kind === 'number' || format.kind === 'percent' ? (
        <Field label="Decimals">
          <NumberInput
            value={format.decimals}
            min={0}
            max={6}
            onChange={(decimals) =>
              props.onChange({
                ...format,
                decimals: Math.max(0, Math.min(6, decimals ?? 0)),
              })
            }
          />
        </Field>
      ) : null}
      {format.kind === 'percent' ? (
        <Field label="Values are">
          <Select
            value={format.from}
            options={[
              { id: 'percent', label: '8 means 8%' },
              { id: 'fraction', label: '0.08 means 8%' },
            ]}
            onChange={(from) => props.onChange({ ...format, from })}
          />
        </Field>
      ) : null}
      {format.kind === 'currency' ? (
        <Field label="Currency">
          <Select
            value={format.currency}
            options={CURRENCIES.map((code) => ({ id: code, label: code }))}
            onChange={(currency) => props.onChange({ ...format, currency })}
          />
        </Field>
      ) : null}
      {format.kind === 'date' ? (
        <Field label="Style">
          <Select
            value={format.style}
            options={[
              { id: 'short', label: 'Short' },
              { id: 'medium', label: 'Medium' },
              { id: 'long', label: 'Long' },
            ]}
            onChange={(style) => props.onChange({ ...format, style })}
          />
        </Field>
      ) : null}
      {format.kind === 'boolean' ? (
        <div className="studio-row">
          <Field label="True">
            <input
              className="studio-input"
              value={format.yes}
              onChange={(event) =>
                props.onChange({ ...format, yes: event.target.value })
              }
            />
          </Field>
          <Field label="False">
            <input
              className="studio-input"
              value={format.no}
              onChange={(event) =>
                props.onChange({ ...format, no: event.target.value })
              }
            />
          </Field>
        </div>
      ) : null}
    </>
  );
}

function ColumnDetails(props: {
  spec: GridSpec;
  column: ColumnSpec;
  onChange: (column: ColumnSpec) => void;
  onMakePrimaryKey: () => void;
}) {
  const { column, spec } = props;
  const set = (patch: Partial<ColumnSpec>) =>
    props.onChange({ ...column, ...patch });
  const grouped = spec.features.grouping.groupBy.length > 0;
  return (
    <div className="studio-column__details">
      <div className="studio-grid2">
        <Field label="Type">
          <Select
            value={column.type}
            options={[
              { id: 'string', label: 'Text' },
              { id: 'number', label: 'Number' },
              { id: 'date', label: 'Date' },
              { id: 'boolean', label: 'Boolean' },
            ]}
            onChange={(type) =>
              set({
                type,
                format: { kind: 'none' },
                align: type === 'number' ? 'end' : undefined,
                // only numbers sum, average, min or max; any type counts
                aggregation:
                  type === 'number' || column.aggregation === 'count'
                    ? column.aggregation
                    : undefined,
              })
            }
          />
        </Field>
        <FormatEditor column={column} onChange={(format) => set({ format })} />
        <Field
          label="Width (px)"
          hint={column.flex ? 'Flex wins over width' : undefined}
        >
          <NumberInput
            value={column.width}
            min={40}
            placeholder={String(spec.features.columnDefaultWidth)}
            onChange={(width) => set({ width })}
          />
        </Field>
        <Field label="Flex" hint="Shares the free space">
          <NumberInput
            value={column.flex}
            min={0}
            step={1}
            placeholder="none"
            onChange={(flex) => set({ flex: flex || undefined })}
          />
        </Field>
        <Field label="Align">
          <Select
            value={column.align ?? 'start'}
            options={[
              { id: 'start', label: 'Start' },
              { id: 'center', label: 'Center' },
              { id: 'end', label: 'End' },
            ]}
            onChange={(align) =>
              set({ align: align === 'start' ? undefined : align })
            }
          />
        </Field>
        <Field label="Pinned">
          <Select
            value={column.pinned ?? 'none'}
            options={[
              { id: 'none', label: 'No' },
              { id: 'start', label: 'Start' },
              { id: 'end', label: 'End' },
            ]}
            onChange={(pinned) =>
              set({ pinned: pinned === 'none' ? undefined : pinned })
            }
          />
        </Field>
        <Field
          label="On group rows"
          hint={grouped ? undefined : 'Shows when the grid is grouped'}
        >
          <Select
            value={column.aggregation ?? 'none'}
            options={[
              { id: 'none', label: 'Nothing' },
              // only numbers add up; any column can count its rows
              ...AGGREGATIONS.filter(
                (item) => column.type === 'number' || item.id === 'count',
              ),
            ]}
            onChange={(aggregation) =>
              set({
                aggregation:
                  aggregation === 'none'
                    ? undefined
                    : (aggregation as Aggregation),
              })
            }
          />
        </Field>
      </div>
      <div className="studio-row studio-row--wrap">
        {spec.features.filtering.enabled &&
        (column.type === 'string' || column.type === 'number') ? (
          <label className="studio-check">
            <input
              type="checkbox"
              checked={column.filterable !== false}
              onChange={(event) =>
                set({ filterable: event.target.checked ? undefined : false })
              }
            />
            Filterable
          </label>
        ) : null}
        {spec.primaryKey === column.field ? (
          <span className="studio-badge">Primary key</span>
        ) : (
          <button
            type="button"
            className="studio-link"
            onClick={props.onMakePrimaryKey}
          >
            Use as primary key
          </button>
        )}
      </div>
    </div>
  );
}

export function ColumnsPanel(props: {
  spec: GridSpec;
  onChange: (spec: GridSpec) => void;
}) {
  const { spec } = props;
  const [open, setOpen] = React.useState<string | null>(null);
  const [dragged, setDragged] = React.useState<number | null>(null);
  const [filter, setFilter] = React.useState('');

  const setColumns = (columns: ColumnSpec[]) =>
    props.onChange({ ...spec, columns });
  const move = (from: number, to: number) => {
    if (to < 0 || to >= spec.columns.length || from === to) return;
    const columns = [...spec.columns];
    const [column] = columns.splice(from, 1);
    columns.splice(to, 0, column);
    setColumns(columns);
  };
  const update = (index: number, column: ColumnSpec) =>
    setColumns(spec.columns.map((item, i) => (i === index ? column : item)));

  const visibleCount = spec.columns.filter((column) => column.visible).length;
  const query = filter.trim().toLowerCase();

  return (
    <div className="studio-columns">
      <div className="studio-row">
        <input
          className="studio-input"
          placeholder={`Filter ${spec.columns.length} columns`}
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
        />
        <button
          type="button"
          className="studio-button studio-button--sm"
          onClick={() =>
            setColumns(
              spec.columns.map((column) => ({
                ...column,
                visible: visibleCount !== spec.columns.length,
              })),
            )
          }
        >
          {visibleCount === spec.columns.length ? 'Hide all' : 'Show all'}
        </button>
      </div>
      <p className="studio-muted">
        Drag to reorder. Hidden columns stay in the column menu.
      </p>
      <ol className="studio-column-list">
        {spec.columns.map((column, index) => {
          if (
            query &&
            !`${column.field} ${column.header}`.toLowerCase().includes(query)
          ) {
            return null;
          }
          const isOpen = open === column.field;
          return (
            <li
              key={column.field}
              className={`studio-column ${
                isOpen ? 'studio-column--open' : ''
              } ${dragged === index ? 'studio-column--dragged' : ''}`}
              draggable={!query}
              onDragStart={(event) => {
                setDragged(index);
                event.dataTransfer.effectAllowed = 'move';
                // Firefox starts a drag only when it carries some data
                event.dataTransfer.setData('text/plain', column.field);
              }}
              onDragEnd={() => setDragged(null)}
              onDragOver={(event) => {
                if (dragged === null) return;
                event.preventDefault();
                if (dragged !== index) {
                  move(dragged, index);
                  setDragged(index);
                }
              }}
            >
              <div className="studio-column__row">
                <span className="studio-column__handle" aria-hidden>
                  ⋮⋮
                </span>
                <input
                  type="checkbox"
                  checked={column.visible}
                  aria-label={`Show ${column.header}`}
                  onChange={(event) =>
                    update(index, { ...column, visible: event.target.checked })
                  }
                />
                <input
                  className="studio-input studio-input--bare"
                  value={column.header}
                  aria-label={`Header of ${column.field}`}
                  onChange={(event) =>
                    update(index, { ...column, header: event.target.value })
                  }
                />
                <span className="studio-column__type" title={column.field}>
                  {column.type === 'string'
                    ? 'abc'
                    : column.type === 'number'
                    ? '123'
                    : column.type === 'date'
                    ? 'date'
                    : 'y/n'}
                </span>
                <span className="studio-column__moves">
                  <button
                    type="button"
                    aria-label="Move up"
                    onClick={() => move(index, index - 1)}
                  >
                    ↑
                  </button>
                  <button
                    type="button"
                    aria-label="Move down"
                    onClick={() => move(index, index + 1)}
                  >
                    ↓
                  </button>
                </span>
                <button
                  type="button"
                  className="studio-column__toggle"
                  aria-expanded={isOpen}
                  aria-label={`Settings of ${column.header}`}
                  onClick={() => setOpen(isOpen ? null : column.field)}
                >
                  {isOpen ? '−' : '+'}
                </button>
              </div>
              {isOpen ? (
                <ColumnDetails
                  spec={spec}
                  column={column}
                  onChange={(next) => update(index, next)}
                  onMakePrimaryKey={() =>
                    props.onChange({ ...spec, primaryKey: column.field })
                  }
                />
              ) : null}
            </li>
          );
        })}
      </ol>
    </div>
  );
}

'use client';

import * as React from 'react';

import {
  Field,
  NumberInput,
  Section,
  Segmented,
  Select,
  Toggle,
} from './controls';
import {
  type FeaturesSpec,
  FRAMEWORK_DOCS_PREFIX,
  type GridSpec,
  type SelectionMode,
  type SortSpec,
} from './spec';

function FieldPicker(props: {
  spec: GridSpec;
  exclude: string[];
  placeholder: string;
  onPick: (field: string) => void;
}) {
  const options = props.spec.columns.filter(
    (column) => !props.exclude.includes(column.field),
  );
  return (
    <select
      className="studio-input"
      value=""
      onChange={(event) => {
        if (event.target.value) props.onPick(event.target.value);
      }}
    >
      <option value="">{props.placeholder}</option>
      {options.map((column) => (
        <option key={column.field} value={column.field}>
          {column.header}
        </option>
      ))}
    </select>
  );
}

function Chips(props: {
  spec: GridSpec;
  fields: string[];
  render?: (field: string, index: number) => React.ReactNode;
  onRemove: (index: number) => void;
}) {
  if (!props.fields.length) return null;
  const header = (field: string) =>
    props.spec.columns.find((column) => column.field === field)?.header ??
    field;
  return (
    <ol className="studio-chips">
      {props.fields.map((field, index) => (
        <li key={field} className="studio-chip">
          <span>{header(field)}</span>
          {props.render?.(field, index)}
          <button
            type="button"
            aria-label={`Remove ${header(field)}`}
            onClick={() => props.onRemove(index)}
          >
            ×
          </button>
        </li>
      ))}
    </ol>
  );
}

export function FeaturesPanel(props: {
  spec: GridSpec;
  onChange: (spec: GridSpec) => void;
}) {
  const { spec } = props;
  const { features } = spec;
  const docs = (path: string) =>
    `${FRAMEWORK_DOCS_PREFIX[spec.framework]}/docs/learn/${path}`;
  const set = <K extends keyof FeaturesSpec>(key: K, value: FeaturesSpec[K]) =>
    props.onChange({ ...spec, features: { ...features, [key]: value } });

  const { sorting, grouping, selection } = features;
  const setSort = (initial: SortSpec[]) =>
    set('sorting', { ...sorting, initial });

  return (
    <div className="studio-stack">
      <Section title="Sorting" docs={docs('sorting/overview')}>
        <Toggle
          label="Sortable columns"
          checked={sorting.enabled}
          onChange={(enabled) => set('sorting', { ...sorting, enabled })}
        />
        {sorting.enabled ? (
          <>
            <Toggle
              label="Sort by several columns"
              hint="Shift + click adds a column to the sort"
              checked={sorting.multiple}
              onChange={(multiple) => set('sorting', { ...sorting, multiple })}
            />
            <Field label="Initial sort">
              <Chips
                spec={spec}
                fields={sorting.initial.map((sort) => sort.field)}
                onRemove={(index) =>
                  setSort(sorting.initial.filter((_, i) => i !== index))
                }
                render={(_, index) => (
                  <button
                    type="button"
                    className="studio-chip__dir"
                    title="Change the direction"
                    onClick={() =>
                      setSort(
                        sorting.initial.map((sort, i) =>
                          i === index
                            ? { ...sort, dir: sort.dir === 1 ? -1 : 1 }
                            : sort,
                        ),
                      )
                    }
                  >
                    {sorting.initial[index].dir === 1 ? '↑ asc' : '↓ desc'}
                  </button>
                )}
              />
              {sorting.multiple || !sorting.initial.length ? (
                <FieldPicker
                  spec={spec}
                  exclude={sorting.initial.map((sort) => sort.field)}
                  placeholder="Add a column to sort by…"
                  onPick={(field) =>
                    setSort([...sorting.initial, { field, dir: 1 }])
                  }
                />
              ) : null}
            </Field>
          </>
        ) : null}
      </Section>

      <Section title="Filtering" docs={docs('filtering/filtering-client-side')}>
        <Toggle
          label="Column filters"
          hint="A filter row under the header. Text and number columns."
          checked={features.filtering.enabled}
          onChange={(enabled) => set('filtering', { enabled })}
        />
      </Section>

      <Section
        title="Grouping"
        docs={docs('grouping-and-pivoting/grouping-rows')}
      >
        <Field label="Group rows by">
          <Chips
            spec={spec}
            fields={grouping.groupBy}
            onRemove={(index) =>
              set('grouping', {
                ...grouping,
                groupBy: grouping.groupBy.filter((_, i) => i !== index),
              })
            }
          />
          <FieldPicker
            spec={spec}
            exclude={grouping.groupBy}
            placeholder={
              grouping.groupBy.length ? 'Then by…' : 'Add a column to group by…'
            }
            onPick={(field) =>
              set('grouping', {
                ...grouping,
                groupBy: [...grouping.groupBy, field],
              })
            }
          />
        </Field>
        {grouping.groupBy.length ? (
          <>
            <Field label="Group column">
              <Segmented
                size="sm"
                value={grouping.renderStrategy}
                options={[
                  { id: 'single-column', label: 'One for all levels' },
                  { id: 'multi-column', label: 'One per level' },
                ]}
                onChange={(renderStrategy) =>
                  set('grouping', { ...grouping, renderStrategy })
                }
              />
            </Field>
            <Toggle
              label="Start collapsed"
              checked={grouping.collapsed}
              onChange={(collapsed) =>
                set('grouping', { ...grouping, collapsed })
              }
            />
            <Toggle
              label="Hide the grouped columns"
              checked={grouping.hideGroupedColumns}
              onChange={(hideGroupedColumns) =>
                set('grouping', { ...grouping, hideGroupedColumns })
              }
            />
            <p className="studio-muted">
              Group rows show the aggregations set on each column (Columns → + →
              On group rows).
            </p>
          </>
        ) : null}
      </Section>

      <Section title="Selection" docs={docs('selection/row-selection')}>
        <Select<SelectionMode>
          value={selection.mode}
          aria-label="Selection"
          options={[
            { id: 'none', label: 'No selection' },
            { id: 'single-row', label: 'One row' },
            { id: 'multi-row', label: 'Several rows' },
            { id: 'multi-cell', label: 'Cells (ranges)' },
          ]}
          onChange={(mode) =>
            props.onChange({
              ...spec,
              features: {
                ...features,
                selection: {
                  mode,
                  checkbox:
                    mode === 'multi-row'
                      ? selection.checkbox || selection.mode !== 'multi-row'
                      : false,
                },
                keyboardNavigation:
                  mode === 'multi-cell' &&
                  features.keyboardNavigation !== 'cell'
                    ? 'cell'
                    : features.keyboardNavigation,
              },
            })
          }
        />
        {selection.mode === 'multi-row' ? (
          <Toggle
            label="Checkbox column"
            checked={selection.checkbox}
            onChange={(checkbox) =>
              set('selection', { ...selection, checkbox })
            }
          />
        ) : null}
      </Section>

      <Section title="Editing" docs={docs('editing/overview')}>
        <Toggle
          label="Edit cells"
          hint="Double click or Enter edits; the primary key column stays read-only"
          checked={features.editing.enabled}
          onChange={(enabled) => set('editing', { enabled })}
        />
      </Section>

      <Section
        title="Keyboard"
        docs={docs('keyboard-navigation/navigating-cells')}
      >
        <Segmented
          size="sm"
          value={features.keyboardNavigation}
          options={[
            { id: 'cell', label: 'Cells' },
            { id: 'row', label: 'Rows' },
            { id: 'none', label: 'Off' },
          ]}
          onChange={(keyboardNavigation) =>
            set('keyboardNavigation', keyboardNavigation)
          }
        />
        {selection.mode === 'multi-cell' &&
        features.keyboardNavigation !== 'cell' ? (
          <p className="studio-muted">
            Cell selection works best with cell navigation.
          </p>
        ) : null}
      </Section>

      <Section title="Columns" docs={docs('columns/fixed-and-flexible-size')}>
        <Field label="Default column width (px)">
          <NumberInput
            value={features.columnDefaultWidth}
            min={40}
            onChange={(width) =>
              set('columnDefaultWidth', width && width >= 40 ? width : 160)
            }
          />
        </Field>
      </Section>
    </div>
  );
}

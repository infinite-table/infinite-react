/*
 * A small drawing of a saved grid, for its card on the start screen: its first
 * columns in its own theme and colors, with bars where the values go. The list
 * of grids has what it needs (`preview`), so nothing else is loaded for it.
 */

import * as React from 'react';

import type { GridPreview } from './saved';

const ROWS = 5;
const COLUMNS = 4;

/** a width (%) that looks like a value, the same one on every render */
function barWidth(type: string, row: number, column: number) {
  const spread = ((row * 7 + column * 5 + row * column * 3) % 10) / 10;
  if (type === 'number') return 28 + spread * 22;
  if (type === 'boolean') return 22;
  if (type === 'date') return 56;
  return 42 + spread * 46;
}

/** shown for a grid whose preview the API didn't send */
const PLAIN: GridPreview['columns'] = [
  { header: '', type: 'string', align: 'start' },
  { header: '', type: 'string', align: 'start' },
  { header: '', type: 'number', align: 'end' },
  { header: '', type: 'date', align: 'start' },
];

export function GridThumbnail(props: {
  preview?: GridPreview;
  /** the mode of a grid without a preview: the site's */
  mode: 'light' | 'dark';
}) {
  const { preview } = props;
  const theme = preview?.theme ?? {
    name: 'default',
    mode: props.mode,
    vars: {},
  };
  const grouped = !!preview?.grouped;
  const collapsed = grouped && preview!.collapsed;
  const columns = [
    ...(grouped ? [{ header: 'Group', type: 'group', align: 'start' }] : []),
    ...(preview?.columns.length ? preview.columns : PLAIN),
  ].slice(0, COLUMNS);

  return (
    <div
      className={`studio-thumb ${
        theme.name === 'default' ? '' : `infinite-theme-name--${theme.name}`
      } infinite-theme-mode--${theme.mode}`}
      style={theme.vars as React.CSSProperties}
      aria-hidden="true"
    >
      <div
        className="studio-thumb__grid"
        style={{
          gridTemplateColumns: columns
            .map(({ type }) =>
              type === 'string' || type === 'group' ? '1.35fr' : '1fr',
            )
            .join(' '),
        }}
      >
        {columns.map((column, index) => (
          <span
            key={index}
            className="studio-thumb__head"
            style={{ textAlign: column.align as 'start' }}
          >
            {column.header}
          </span>
        ))}
        {Array.from({ length: ROWS }, (_, row) => {
          // two groups with two rows each; or only groups, when they start
          // collapsed
          const groupRow = grouped && (collapsed || row % 3 === 0);
          return columns.map((column, index) => {
            const empty = grouped && (groupRow ? index > 0 : index === 0);
            return (
              <span
                key={`${row}.${index}`}
                className={`studio-thumb__cell ${
                  row % 2 ? 'studio-thumb__cell--odd' : ''
                } ${groupRow ? 'studio-thumb__cell--group' : ''} ${
                  // the active cell shows the grid's accent color
                  row === 1 && index === (collapsed ? 0 : 1)
                    ? 'studio-thumb__cell--active'
                    : ''
                }`}
                style={{ justifyContent: column.align }}
              >
                {groupRow && index === 0 ? (
                  <svg
                    viewBox="0 0 10 10"
                    className={collapsed ? undefined : 'studio-thumb__open'}
                  >
                    <path d="M3 1l4 4-4 4z" fill="currentColor" />
                  </svg>
                ) : null}
                {empty ? null : (
                  <i
                    style={{ width: `${barWidth(column.type, row, index)}%` }}
                  />
                )}
              </span>
            );
          });
        })}
      </div>
    </div>
  );
}

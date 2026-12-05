/*
 * Specs that cover the code generators' branches. scripts/check-studio.mjs
 * generates each one in every framework and type-checks the result.
 */

import { prepareRows } from './infer';
import {
  type ColumnSpec,
  type GridSpec,
  DEFAULT_TDGP_URL,
  defaultFeatures,
  defaultTheme,
} from './spec';

const orderColumns: ColumnSpec[] = [
  {
    field: 'id',
    header: 'Id',
    type: 'number',
    visible: true,
    width: 80,
    align: 'end',
    format: { kind: 'none' },
    pinned: 'start',
  },
  {
    field: 'orderDate',
    header: 'Order date',
    type: 'date',
    visible: true,
    format: { kind: 'date', style: 'medium' },
  },
  {
    field: 'customer',
    header: 'Customer',
    type: 'string',
    visible: true,
    flex: 1,
    format: { kind: 'none' },
  },
  {
    field: 'country',
    header: 'Country',
    type: 'string',
    visible: true,
    format: { kind: 'none' },
  },
  {
    field: 'quantity',
    header: 'Qty',
    type: 'number',
    visible: true,
    align: 'end',
    format: { kind: 'none' },
    aggregation: 'sum',
  },
  {
    field: 'price',
    header: 'Price',
    type: 'number',
    visible: true,
    align: 'end',
    format: { kind: 'currency', currency: 'USD' },
    aggregation: 'avg',
  },
  {
    field: 'discountPercent',
    header: 'Discount',
    type: 'number',
    visible: true,
    align: 'end',
    format: { kind: 'percent', from: 'percent', decimals: 1 },
    aggregation: 'max',
  },
  {
    field: 'lineTotal',
    header: 'Total',
    type: 'number',
    visible: true,
    align: 'end',
    format: { kind: 'number', decimals: 2 },
    aggregation: 'min',
  },
  {
    field: 'status',
    header: 'Status',
    type: 'string',
    visible: true,
    format: { kind: 'none' },
    aggregation: 'count',
    filterable: false,
  },
  {
    field: 'paid',
    header: 'Paid',
    type: 'boolean',
    visible: true,
    format: { kind: 'boolean', yes: 'Yes', no: 'No' },
  },
  {
    field: 'salesRep',
    header: 'Sales rep',
    type: 'string',
    visible: false,
    format: { kind: 'none' },
  },
];

export const ORDERS_SPEC: GridSpec = {
  v: 1,
  framework: 'react',
  title: 'Orders by country',
  data: {
    kind: 'tdgp',
    url: DEFAULT_TDGP_URL,
    dataset: 'orders@2',
    title: 'Orders',
    limit: 2000,
  },
  primaryKey: 'id',
  columns: orderColumns,
  features: {
    ...defaultFeatures(),
    sorting: {
      enabled: true,
      multiple: true,
      initial: [
        { field: 'country', dir: 1 },
        { field: 'price', dir: -1 },
      ],
    },
    filtering: { enabled: true },
    grouping: {
      groupBy: ['country'],
      renderStrategy: 'single-column',
      collapsed: true,
      hideGroupedColumns: true,
    },
    selection: { mode: 'multi-row', checkbox: true },
  },
  theme: {
    name: 'terminal',
    mode: 'dark',
    density: 'compact',
    vars: { '--infinite-accent-color': '#22c55e' },
  },
};

const pasted = prepareRows([
  {
    'First name': 'Ada',
    score: 91.5,
    joined: '2023-04-01',
    active: true,
    team: 'Core',
  },
  {
    'First name': 'Linus',
    score: 78,
    joined: '2022-11-20',
    active: false,
    team: 'Core',
  },
  {
    'First name': 'Grace',
    score: null,
    joined: '2024-01-15',
    active: true,
    team: "O'Reilly",
  },
]);

export const PASTED_SPEC: GridSpec = {
  v: 1,
  framework: 'react',
  title: 'team scores',
  data: { kind: 'inline', name: 'scores.csv', rows: pasted.rows },
  primaryKey: pasted.primaryKey,
  columns: pasted.columns,
  features: {
    ...defaultFeatures(),
    sorting: {
      enabled: true,
      multiple: false,
      initial: [{ field: 'score', dir: -1 }],
    },
    grouping: {
      groupBy: ['team'],
      renderStrategy: 'multi-column',
      collapsed: false,
      hideGroupedColumns: false,
    },
    selection: { mode: 'single-row', checkbox: false },
    editing: { enabled: true },
    keyboardNavigation: 'row',
  },
  theme: { ...defaultTheme('light'), name: 'sheet', density: 'spacious' },
};

export const PLAIN_SPEC: GridSpec = {
  v: 1,
  framework: 'react',
  title: 'Developers',
  data: {
    kind: 'tdgp',
    url: DEFAULT_TDGP_URL,
    dataset: 'developers-1k@1',
    limit: 1000,
  },
  primaryKey: 'id',
  columns: [
    {
      field: 'id',
      header: 'Id',
      type: 'number',
      visible: true,
      format: { kind: 'none' },
    },
    {
      field: 'firstName',
      header: 'First Name',
      type: 'string',
      visible: true,
      format: { kind: 'none' },
    },
    {
      field: 'salary',
      header: 'Salary',
      type: 'number',
      visible: true,
      format: { kind: 'currency', currency: 'eur' },
    },
  ],
  features: {
    ...defaultFeatures(),
    sorting: { enabled: false, multiple: false, initial: [] },
    selection: { mode: 'multi-cell', checkbox: false },
    keyboardNavigation: 'none',
  },
  theme: defaultTheme('dark'),
};

/** a primary key that can't be written into a template attribute as it is */
const QUOTED_KEY = 'say "hi" {to} `you`';
export const QUOTED_KEY_SPEC: GridSpec = {
  ...PLAIN_SPEC,
  title: 'Quoted key',
  data: {
    kind: 'inline',
    name: 'quoted.json',
    rows: [{ [QUOTED_KEY]: 1, firstName: 'Ada', salary: 10 }],
  },
  primaryKey: QUOTED_KEY,
  columns: [
    { ...PLAIN_SPEC.columns[0], field: QUOTED_KEY, header: 'Key' },
    ...PLAIN_SPEC.columns.slice(1),
  ],
};

export const FIXTURES: Record<string, GridSpec> = {
  orders: ORDERS_SPEC,
  pasted: PASTED_SPEC,
  plain: PLAIN_SPEC,
  quotedKey: QUOTED_KEY_SPEC,
};

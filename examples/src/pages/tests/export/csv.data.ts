import type { InfiniteTableColumn } from '@infinite-table/infinite-react';

export type CsvRow = {
  id: number;
  label: string;
  amount: number;
  note: string;
};

// text that starts like a formula, negative and decimal numbers, a value
// starting with a line feed, a full-width equals sign, quotes and commas
export const csvRows: CsvRow[] = [
  { id: 1, label: '=SUM(A1:A2)', amount: -12.5, note: 'plain' },
  { id: 2, label: '+1', amount: 3.25, note: 'a, b "c"' },
  { id: 3, label: '-minus', amount: -0.5, note: '\nstarts with LF' },
  { id: 4, label: '@at', amount: 1000, note: '＝full-width' },
  { id: 5, label: '\ttab', amount: 0, note: '' },
];

export const csvColumns: Record<string, InfiniteTableColumn<CsvRow>> = {
  id: { field: 'id', header: 'Id', type: 'number' },
  label: { field: 'label', header: 'Label' },
  amount: { field: 'amount', header: 'Amount', type: 'number' },
  note: { field: 'note', header: 'Note' },
};

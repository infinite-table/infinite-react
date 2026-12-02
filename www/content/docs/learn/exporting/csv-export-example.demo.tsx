import * as React from 'react';
import {
  DataSource,
  InfiniteTable,
  exportToCsv,
} from '@infinite-table/infinite-react';
import type {
  CsvExportOptions,
  CsvFormatOptions,
  InfiniteTableApi,
  InfiniteTablePropColumns,
} from '@infinite-table/infinite-react';

import { orders } from './orders-data';
import type { Order } from './orders-data';

const columns: InfiniteTablePropColumns<Order> = {
  product: { field: 'product', header: 'Product', defaultWidth: 200 },
  customer: { field: 'customer', header: 'Customer' },
  unitPrice: { field: 'unitPrice', header: 'Unit Price', type: 'number' },
  quantity: { field: 'quantity', header: 'Quantity', type: 'number' },
  discount: { field: 'discount', header: 'Discount', type: 'number' },
  orderDate: { field: 'orderDate', header: 'Order Date', type: 'date' },
  note: { field: 'note', header: 'Note', defaultWidth: 220 },
};

type FormatName = 'locale' | 'fixed' | 'semicolon';

const formats: Record<FormatName, CsvFormatOptions> = {
  // the defaults follow the browser's locale
  locale: {},
  // the same file in every browser, for programs that read it
  fixed: { separator: ',', decimalSeparator: '.' },
  // what Excel reads in locales with a decimal comma
  semicolon: { separator: ';', decimalSeparator: ',' },
};

const toolbarStyle: React.CSSProperties = {
  color: 'var(--infinite-cell-color)',
  padding: 10,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 8,
};

const buttonStyle: React.CSSProperties = {
  padding: '4px 10px',
  border: '1px solid currentColor',
  borderRadius: 4,
  color: 'inherit',
  background: 'transparent',
};

const preStyle: React.CSSProperties = {
  color: 'var(--infinite-cell-color)',
  margin: '0 10px 10px',
  padding: 8,
  maxHeight: 150,
  overflow: 'auto',
  fontSize: 12,
  border: '1px solid currentColor',
};

export default function CsvExportExample() {
  const [api, setApi] = React.useState<InfiniteTableApi<Order> | null>(null);
  const [format, setFormat] = React.useState<FormatName>('locale');
  const [escapeFormulas, setEscapeFormulas] = React.useState(true);
  const [text, setText] = React.useState('');

  const options: CsvExportOptions<Order> = {
    ...formats[format],
    escapeFormulas,
  };

  return (
    <>
      <div style={toolbarStyle}>
        <select
          value={format}
          onChange={(event) => setFormat(event.target.value as FormatName)}
        >
          <option value="locale">The browser's locale</option>
          <option value="fixed">Comma separated, decimal point</option>
          <option value="semicolon">Semicolon separated, decimal comma</option>
        </select>
        <label>
          <input
            type="checkbox"
            checked={escapeFormulas}
            onChange={(event) => setEscapeFormulas(event.target.checked)}
          />
          Escape formulas
        </label>
        <button
          style={buttonStyle}
          disabled={!api}
          onClick={() => {
            exportToCsv(api!, { ...options, fileName: 'orders' }).catch(
              console.error,
            );
          }}
        >
          Download CSV
        </button>
        <button
          style={buttonStyle}
          disabled={!api}
          onClick={() => {
            exportToCsv(api!, { ...options, download: false })
              .then((blob) => blob.text())
              .then(setText, console.error);
          }}
        >
          Show the CSV
        </button>
      </div>
      {text ? <pre style={preStyle}>{text}</pre> : null}
      <DataSource<Order> primaryKey="id" data={orders}>
        <InfiniteTable<Order>
          debugId="csv-export-example"
          columns={columns}
          columnDefaultWidth={110}
          onReady={({ api }) => setApi(api)}
        />
      </DataSource>
    </>
  );
}

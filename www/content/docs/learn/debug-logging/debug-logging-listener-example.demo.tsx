import * as React from 'react';
import { DataSource, InfiniteTable, debug } from '@infinite-table/infinite-react';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-react';

type Developer = {
  id: number;
  firstName: string;
  country: string;
  stack: string;
  age: number;
};

const developers: Developer[] = [
  { id: 1, firstName: 'Nya', country: 'India', stack: 'frontend', age: 24 },
  { id: 2, firstName: 'Axel', country: 'Mexico', stack: 'backend', age: 46 },
  { id: 3, firstName: 'Gonzalo', country: 'Canada', stack: 'frontend', age: 54 },
  { id: 4, firstName: 'Sherwood', country: 'France', stack: 'full-stack', age: 43 },
  { id: 5, firstName: 'Alexandre', country: 'Germany', stack: 'backend', age: 23 },
  { id: 6, firstName: 'Mariane', country: 'India', stack: 'full-stack', age: 34 },
];

const columns: InfiniteTablePropColumns<Developer> = {
  firstName: { field: 'firstName', header: 'First Name' },
  country: { field: 'country', header: 'Country' },
  stack: { field: 'stack', header: 'Stack' },
  age: { field: 'age', header: 'Age', type: 'number' },
};

type Message = { id: number; channel: string; text: string };

// the arguments are the ones the grid logged: text, numbers and objects
const toText = (arg: unknown) => {
  if (typeof arg === 'object' && arg !== null && !Array.isArray(arg)) {
    try {
      return JSON.stringify(arg);
    } catch (e) {
      return '[object]';
    }
  }
  return String(arg);
};

let messages: Message[] = [];
let pending: Message[] = [];
let nextId = 0;
let timeoutId: ReturnType<typeof setTimeout> | undefined;
const listeners = new Set<() => void>();

// Subscribed before the grid is created, so its first messages are received
// too. The listener is called for every message, printed or not.
debug.onLogIntent('IT:*', ({ channel, args }) => {
  pending.push({
    id: nextId++,
    channel,
    text: args.map(toText).join(' '),
  });

  // the grid can log while it renders: update the list later
  timeoutId ??= setTimeout(() => {
    timeoutId = undefined;
    messages = [...pending.reverse(), ...messages].slice(0, 50);
    pending = [];
    listeners.forEach((listener) => listener());
  });
});

const subscribe = (listener: () => void) => {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
};
const getMessages = () => messages;

const toolbarStyle: React.CSSProperties = {
  color: 'var(--infinite-cell-color)',
  padding: 10,
  display: 'flex',
  flexWrap: 'wrap',
  alignItems: 'center',
  gap: 8,
};

const listStyle: React.CSSProperties = {
  color: 'var(--infinite-cell-color)',
  margin: '0 10px 10px',
  padding: 8,
  height: 130,
  overflow: 'auto',
  fontSize: 12,
  border: '1px solid currentColor',
};

export default function DebugLoggingListenerExample() {
  const received = React.useSyncExternalStore(subscribe, getMessages);
  const [printing, setPrinting] = React.useState(false);

  return (
    <>
      <div style={toolbarStyle}>
        Sort a column to see the messages of the grid.
        <label>
          <input
            type="checkbox"
            checked={printing}
            onChange={(event) => {
              setPrinting(event.target.checked);
              // an empty pattern prints nothing
              debug.enable = event.target.checked ? 'IT:*' : '';
            }}
          />
          Print them in the console too
        </label>
      </div>
      <div style={listStyle}>
        {received.length === 0 ? 'No messages yet.' : null}
        {received.map((message) => (
          <div key={message.id}>
            <b>{message.channel}</b> {message.text}
          </div>
        ))}
      </div>
      <DataSource<Developer> primaryKey="id" data={developers}>
        <InfiniteTable<Developer>
          debugId="team"
          columns={columns}
          columnDefaultWidth={130}
        />
      </DataSource>
    </>
  );
}

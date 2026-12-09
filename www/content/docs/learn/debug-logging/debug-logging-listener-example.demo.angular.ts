import { Component, DestroyRef, inject, signal } from '@angular/core';

import {
  DataSource,
  InfiniteTable,
  debug,
} from '@infinite-table/infinite-angular';
import type { InfiniteTablePropColumns } from '@infinite-table/infinite-angular';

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

@Component({
  selector: 'demo-root',
  imports: [DataSource, InfiniteTable],
  template: `
    <div
      style="color: var(--infinite-cell-color); padding: 10px; display: flex; flex-wrap: wrap; align-items: center; gap: 8px"
    >
      Sort a column to see the messages of the grid.
      <label>
        <input
          type="checkbox"
          [checked]="printing()"
          (change)="setPrinting($any($event.target).checked)"
        />Print them in the console too
      </label>
    </div>
    <div
      style="color: var(--infinite-cell-color); margin: 0 10px 10px; padding: 8px; height: 130px; overflow: auto; font-size: 12px; border: 1px solid currentColor"
    >
      @if (messages().length === 0) {
        No messages yet.
      }
      @for (message of messages(); track message.id) {
        <div><b>{{ message.channel }}</b>&ngsp;{{ message.text }}</div>
      }
    </div>
    <infinite-data-source primaryKey="id" [data]="developers">
      <infinite-table
        debugId="team"
        [columns]="columns"
        [columnDefaultWidth]="130"
      />
    </infinite-data-source>
  `,
})
export default class App {
  protected readonly developers = developers;
  protected readonly columns = columns;

  protected readonly messages = signal<Message[]>([]);
  protected readonly printing = signal(false);

  constructor() {
    let nextId = 0;
    let pending: Message[] = [];
    let timeoutId: ReturnType<typeof setTimeout> | undefined;

    // Subscribed before the grid is created, so its first messages are
    // received too. The listener is called for every message, printed or not.
    const unsubscribe = debug.onLogIntent('IT:*', ({ channel, args }) => {
      pending.push({
        id: nextId++,
        channel,
        text: args.map(toText).join(' '),
      });

      // the grid can log while it renders: update the list later
      timeoutId ??= setTimeout(() => {
        timeoutId = undefined;
        const received = pending;
        pending = [];
        this.messages.update((current) =>
          [...received.reverse(), ...current].slice(0, 50),
        );
      });
    });

    inject(DestroyRef).onDestroy(() => {
      unsubscribe();
      clearTimeout(timeoutId);
    });
  }

  protected setPrinting(printing: boolean) {
    this.printing.set(printing);
    // an empty pattern prints nothing
    debug.enable = printing ? 'IT:*' : '';
  }
}

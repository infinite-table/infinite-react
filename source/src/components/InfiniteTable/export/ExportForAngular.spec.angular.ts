/**
 * The export functions from the Angular entry, on a mounted grid:
 * exportToCsv (download: false) and getExportData.
 */
import { Component } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import {
  DataSource,
  InfiniteTable,
  exportToCsv,
  exportToExcel,
  getExportData,
} from '../../../index.angular';

type Person = { id: number; name: string; age: number };

const people: Person[] = [
  { id: 1, name: 'Ana', age: 30 },
  { id: 2, name: 'Bob', age: 40 },
];

class ResizeObserverMock {
  observe() {}
  unobserve() {}
  disconnect() {}
}
if (typeof (globalThis as any).ResizeObserver === 'undefined') {
  (globalThis as any).ResizeObserver = ResizeObserverMock;
}

let readyApi: any = null;

@Component({
  selector: 'export-host',
  imports: [DataSource, InfiniteTable],
  template: `
    <infinite-data-source primaryKey="id" [data]="data">
      <infinite-table
        [columns]="columns"
        [domProps]="domProps"
        (ready)="onReady($event)"
      />
    </infinite-data-source>
  `,
})
class ExportHost {
  protected readonly data = people;
  protected readonly columns = {
    name: { field: 'name', header: 'Name' },
    age: { field: 'age', header: 'Age', type: 'number' },
  };
  protected readonly domProps = { style: { height: '400px', width: '600px' } };
  onReady(event: { api: any }) {
    readyApi = event.api;
  }
}

async function settle(fixture: {
  detectChanges(): void;
  whenStable(): Promise<unknown>;
}) {
  for (let i = 0; i < 5; i++) {
    fixture.detectChanges();
    await fixture.whenStable();
    await new Promise((resolve) => setTimeout(resolve, 20));
  }
}

async function blobText(blob: Blob): Promise<string> {
  if (typeof (blob as any).text === 'function') {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe('export from the Angular entry', () => {
  it('exports the three functions', () => {
    expect(typeof exportToExcel).toBe('function');
    expect(typeof exportToCsv).toBe('function');
    expect(typeof getExportData).toBe('function');
  });

  it('exports a mounted grid as CSV and as data', async () => {
    readyApi = null;
    const fixture = TestBed.createComponent(ExportHost);
    await settle(fixture);
    expect(readyApi).toBeTruthy();

    const blob = await exportToCsv(readyApi, {
      download: false,
      separator: ',',
      decimalSeparator: '.',
    });
    expect(await blobText(blob)).toBe('Name,Age\r\nAna,30\r\nBob,40');

    const data = getExportData(readyApi);
    const rows = Array.from(data.rows);
    expect(data.columns.map((c) => c.id)).toEqual(['name', 'age']);
    expect(rows.map((r) => r.cells.map((c) => c.value))).toEqual([
      ['Ana', 30],
      ['Bob', 40],
    ]);
    fixture.destroy();
  });
});

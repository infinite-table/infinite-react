/**
 * Rows found by their primary key, and live updates, with the Angular
 * DataSource. React: rowsByPrimaryKey.jestspec.tsx, which has more of it.
 */
import { Component, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { describe, expect, it } from 'vitest';

import { DataSource } from '../../index.angular';

type Person = { id: number; name: string; age: number };

const people: Person[] = [
  { id: 1, name: 'bob', age: 30 },
  { id: 2, name: 'alice', age: 20 },
  { id: 3, name: 'carol', age: 40 },
];

let dataSourceApi: any = null;

@Component({
  selector: 'data-source-host',
  imports: [DataSource],
  template: `
    <infinite-data-source
      primaryKey="id"
      [data]="data"
      [sortInfo]="sortInfo()"
      (ready)="onReady($event)"
    />
  `,
})
class DataSourceHost {
  protected readonly data = people;
  readonly sortInfo = signal<any>(null);
  onReady(api: any) {
    dataSourceApi = api;
  }
}

describe('Angular DataSource', () => {
  it('finds the rows by their primary key after sorting, updating and unsorting', async () => {
    dataSourceApi = null;
    const fixture = TestBed.createComponent(DataSourceHost);
    const settle = async () => {
      for (let i = 0; i < 5; i++) {
        fixture.detectChanges();
        await fixture.whenStable();
        await new Promise((resolve) => setTimeout(resolve, 10));
      }
    };
    await settle();
    expect(dataSourceApi).toBeTruthy();

    // every row is found, at the index it is shown at
    const ids = () => {
      const rowInfos: any[] = dataSourceApi.getRowInfoArray();
      rowInfos.forEach((rowInfo, index) => {
        expect(dataSourceApi.getIndexByPrimaryKey(rowInfo.id)).toBe(index);
        expect(dataSourceApi.getRowInfoByPrimaryKey(rowInfo.id)).toBe(rowInfo);
      });
      return rowInfos.map((rowInfo) => rowInfo.id);
    };
    expect(ids()).toEqual([1, 2, 3]);

    fixture.componentInstance.sortInfo.set({
      field: 'age',
      dir: 1,
      type: 'number',
    });
    await settle();
    expect(ids()).toEqual([2, 1, 3]);

    dataSourceApi.updateData({ id: 2, name: 'ALICE', age: 35 });
    await settle();
    expect(ids()).toEqual([1, 2, 3]);

    fixture.componentInstance.sortInfo.set(null);
    await settle();
    const before = dataSourceApi.getRowInfoArray();
    dataSourceApi.updateData({ id: 3, name: 'CAROL' });
    await settle();
    expect(ids()).toEqual([1, 2, 3]);
    expect(
      dataSourceApi.getRowInfoArray().map((rowInfo: any) => rowInfo.data.name),
    ).toEqual(['bob', 'ALICE', 'CAROL']);
    // the other rows keep their rowInfo
    expect(
      dataSourceApi
        .getRowInfoArray()
        .map((rowInfo: any, index: number) => rowInfo === before[index]),
    ).toEqual([true, true, false]);

    fixture.destroy();
  });
});

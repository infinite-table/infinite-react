/**
 * Dates as ISO strings in a `type: 'date'` column. Shared by the React, Vue
 * and Angular pages.
 */
export type Shipment = { id: number; shipDate: string | null };

export const shipments: Shipment[] = [
  { id: 1, shipDate: '2023-06-24' },
  { id: 2, shipDate: '2020-11-02' },
  { id: 3, shipDate: null },
  { id: 4, shipDate: '2021-04-04T10:30:00' },
  { id: 5, shipDate: '2020-11-24' },
  { id: 6, shipDate: '2021-04-04T08:00:00' },
];

export const columns = {
  id: { field: 'id' as const, type: 'number' },
  shipDate: { field: 'shipDate' as const, type: 'date' },
};

export const domProps = { style: { height: '80vh' } };

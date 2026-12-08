export type Order = {
  id: number;
  customer: string;
  country: string;
  status: 'New' | 'Paid' | 'Shipped' | 'Cancelled';
  product: string;
  quantity: number;
  /** in US dollars */
  amount: number;
  /** ISO date, e.g. 2026-03-04 */
  orderedAt: string;
};

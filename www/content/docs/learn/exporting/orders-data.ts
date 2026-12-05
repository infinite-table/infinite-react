// The orders shown by the number format and CSV demos of the export pages.
export type Order = {
  id: number;
  product: string;
  customer: string;
  unitPrice: number;
  quantity: number;
  discount: number;
  orderDate: Date;
  note: string;
};

export const orders: Order[] = [
  {
    id: 1,
    product: 'Desk lamp',
    customer: 'Müller GmbH',
    unitPrice: 24.5,
    quantity: 12,
    discount: 0.05,
    orderDate: new Date(2026, 0, 15),
    note: '',
  },
  {
    id: 2,
    product: 'Office chair, ergonomic',
    customer: 'Nordic Supply',
    unitPrice: 189.99,
    quantity: 4,
    discount: 0.1,
    orderDate: new Date(2026, 1, 3),
    note: 'Deliver to the "back" entrance',
  },
  {
    id: 3,
    product: 'Notebook A5',
    customer: 'Café Olé',
    unitPrice: 3.25,
    quantity: 250,
    discount: 0.125,
    orderDate: new Date(2026, 1, 21),
    note: '-10% if paid early',
  },
  {
    id: 4,
    product: 'Monitor 27"',
    customer: 'Brightline Ltd',
    unitPrice: 329,
    quantity: 6,
    discount: 0,
    orderDate: new Date(2026, 2, 9),
    note: '=TOTAL agreed by phone',
  },
  {
    id: 5,
    product: 'USB-C hub',
    customer: 'Nordic Supply',
    unitPrice: 39.9,
    quantity: 30,
    discount: 0.075,
    orderDate: new Date(2026, 3, 1),
    note: '',
  },
  {
    id: 6,
    product: 'Whiteboard',
    customer: 'Müller GmbH',
    unitPrice: 119,
    quantity: 2,
    discount: 0,
    orderDate: new Date(2026, 3, 28),
    note: 'Two sizes:\n90 × 120 and 120 × 180',
  },
];

export type OrderStatus = 'New' | 'Paid' | 'Shipped' | 'Cancelled';

export type Order = {
  id: number;
  customer: string;
  country: string;
  status: OrderStatus;
  product: string;
  quantity: number;
  /** in US dollars */
  amount: number;
  /** ISO date, e.g. 2026-03-04 */
  orderedAt: string;
};

const CUSTOMERS = [
  'Alder Foods',
  'Birch & Co',
  'Cedar Labs',
  'Dune Travel',
  'Elm Street Books',
  'Fjord Outdoor',
  'Grove Market',
  'Harbor Tools',
  'Iris Optics',
  'Juniper Cafe',
];
const COUNTRIES = ['Brazil', 'Canada', 'France', 'Germany', 'Japan', 'Spain'];
const STATUSES: OrderStatus[] = ['New', 'Paid', 'Shipped', 'Cancelled'];
const PRODUCTS = [
  { name: 'Desk lamp', price: 39.5 },
  { name: 'Keyboard', price: 89 },
  { name: 'Monitor', price: 249.99 },
  { name: 'Office chair', price: 319 },
  { name: 'Webcam', price: 64.25 },
];

/** The same rows every time: a small generator with a fixed seed. */
export function createOrders(count: number): Order[] {
  let seed = 42;
  const next = (max: number) => {
    seed = (seed * 1103515245 + 12345) % 2147483648;
    return Math.floor((seed / 2147483648) * max);
  };
  return Array.from({ length: count }, (_, index) => {
    const product = PRODUCTS[next(PRODUCTS.length)];
    const quantity = 1 + next(40);
    return {
      id: index + 1,
      customer: CUSTOMERS[next(CUSTOMERS.length)],
      country: COUNTRIES[next(COUNTRIES.length)],
      status: STATUSES[next(STATUSES.length)],
      product: product.name,
      quantity,
      amount: Math.round(quantity * product.price * 100) / 100,
      orderedAt: new Date(Date.UTC(2026, 0, 1 + next(300)))
        .toISOString()
        .slice(0, 10),
    };
  });
}

export const orders: Order[] = createOrders(500);

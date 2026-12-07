// The rows of the progress demo of the Excel Export page, generated in the
// browser: enough cells for an export to take a few seconds. The monthly
// columns are computed from the row, so the rows stay small.
export type Sale = {
  id: number;
  product: string;
  region: string;
};

const products = [
  'Desk lamp',
  'Office chair',
  'Notebook A5',
  'Monitor 27"',
  'USB-C hub',
  'Whiteboard',
];
const regions = ['North', 'East', 'South', 'West'];

// two years of months: 'Jan 2025' … 'Dec 2026'
export const months = Array.from({ length: 24 }, (_, index) =>
  new Date(2025, index, 1).toLocaleDateString('en-US', {
    month: 'short',
    year: 'numeric',
  }),
);

export function unitsSold(sale: Sale, monthIndex: number) {
  return 1 + ((sale.id * 37 + monthIndex * 11) % 50);
}

export function totalUnits(sale: Sale) {
  let total = 0;
  for (let index = 0; index < months.length; index++) {
    total += unitsSold(sale, index);
  }
  return total;
}

export function generateSales(count: number): Sale[] {
  const sales: Sale[] = new Array(count);
  for (let i = 0; i < count; i++) {
    sales[i] = {
      id: i + 1,
      product: products[i % products.length],
      region: regions[(i * 7) % regions.length],
    };
  }
  return sales;
}

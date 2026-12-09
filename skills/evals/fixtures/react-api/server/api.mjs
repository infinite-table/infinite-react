// The orders API of API.md: `npm run api`
import http from 'node:http';

import { createOrders } from './orders.ts';

const ORDERS = createOrders(20_000);
const FILTERS = ['customer', 'country', 'product'];

/** Answers `GET /api/orders?…`: the status and the JSON. */
export function answer(url) {
  const { pathname, searchParams } = new URL(url, 'http://localhost');
  if (pathname !== '/api/orders') {
    return { status: 404, json: { error: 'Not found' } };
  }
  const limit = Number(searchParams.get('limit'));
  const offset = Number(searchParams.get('offset') ?? 0);
  if (!Number.isInteger(limit) || limit < 1 || limit > 500) {
    return { status: 400, json: { error: 'limit must be 1 to 500' } };
  }
  if (!Number.isInteger(offset) || offset < 0) {
    return { status: 400, json: { error: 'offset must be 0 or more' } };
  }

  let items = ORDERS;
  for (const field of FILTERS) {
    const text = searchParams.get(field)?.toLowerCase();
    if (text) {
      items = items.filter((order) => order[field].toLowerCase().includes(text));
    }
  }

  const sort = searchParams.get('sort');
  if (sort) {
    const field = sort.replace(/^-/, '');
    if (!(field in ORDERS[0])) {
      return { status: 400, json: { error: `can't sort by ${field}` } };
    }
    const dir = sort.startsWith('-') ? -1 : 1;
    items = items.toSorted(
      (a, b) =>
        dir * (a[field] < b[field] ? -1 : a[field] > b[field] ? 1 : 0) ||
        a.id - b.id,
    );
  }

  return {
    status: 200,
    json: { items: items.slice(offset, offset + limit), total: items.length },
  };
}

if (import.meta.main) {
  http
    .createServer((request, response) => {
      const { status, json } = answer(request.url);
      response.writeHead(status, { 'content-type': 'application/json' });
      response.end(JSON.stringify(json));
    })
    .listen(4010, () => console.log('http://localhost:4010/api/orders'));
}

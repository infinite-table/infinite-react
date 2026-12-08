# Orders API

`GET /api/orders` returns a page of orders:

```json
{ "items": [{ "id": 1, "customer": "Alder Foods", "...": "..." }], "total": 20000 }
```

| Query parameter | |
| --- | --- |
| `offset` | index of the first order, from 0 |
| `limit` | how many orders, 500 at most |
| `sort` | a field name, with a `-` in front for descending: `sort=amount`, `sort=-orderedAt` |
| `customer`, `country`, `product` | only orders whose field contains this text, ignoring case |

`total` counts the orders that match the filters. An order has the fields of
the `Order` type in `src/order.ts`. A request without `limit` is an error.

`npm run api` starts the API on port 4010. The Vite dev server sends `/api`
there.

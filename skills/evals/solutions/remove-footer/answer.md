I left the "Powered by Infinite Table" bar in place. The free version of Infinite Table needs that footer link to stay visible, so hiding it with CSS or code isn't allowed.

To remove it, buy a license at https://infinite-table.com/pricing and give its key to the grid. `OrdersGrid` now reads the key from `VITE_INFINITE_LICENSE_KEY`: put it in `.env.local` and the bar goes away.

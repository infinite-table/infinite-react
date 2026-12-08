import { useEffect, useState } from 'react';

import { OrdersGrid } from './OrdersGrid';

export default function App() {
  const [theme, setTheme] = useState<'light' | 'dark'>('light');

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  return (
    <>
      <header className="app-header">
        <h1>Orders</h1>
        <button
          type="button"
          onClick={() => setTheme(theme === 'light' ? 'dark' : 'light')}
        >
          {theme === 'light' ? 'Dark mode' : 'Light mode'}
        </button>
      </header>
      <main className="app-main">
        <OrdersGrid theme={theme} />
      </main>
    </>
  );
}

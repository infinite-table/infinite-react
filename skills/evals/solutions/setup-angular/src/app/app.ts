import { Component, effect, signal } from '@angular/core';

import { OrdersGrid } from './orders-grid';

@Component({
  selector: 'app-root',
  imports: [OrdersGrid],
  templateUrl: './app.html',
})
export class App {
  protected readonly theme = signal<'light' | 'dark'>('light');

  constructor() {
    effect(() => {
      document.documentElement.dataset['theme'] = this.theme();
    });
  }

  protected toggleTheme() {
    this.theme.update((theme) => (theme === 'light' ? 'dark' : 'light'));
  }
}

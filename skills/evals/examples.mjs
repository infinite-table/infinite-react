// Builds the examples of the skill (the first code block of each file in
// infinite-dev/references) with the published packages, or with local ones,
// and opens them in a browser: an agent copies these, so they have to work.
//
//   node skills/evals/examples.mjs <a folder outside of this repo>
//                                  [--package <tarball or folder of tarballs>]
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { parseArgs } from 'node:util';

import { serve } from './grade.mjs';
import {
  checkPackages,
  createWorkspace,
  installedSpec,
  localPackages,
} from './workspace.mjs';

const require = createRequire(
  path.join(import.meta.dirname, '../../examples/package.json'),
);
const REFERENCES = path.join(import.meta.dirname, '../infinite-dev/references');

const PRODUCTS = `[
  { sku: 'A-1', name: 'Lamp', stock: 9, price: 39.5, addedOn: '2026-03-04' },
  { sku: 'A-2', name: 'Chair', stock: 10, price: 1249, addedOn: '2025-12-24' },
  { sku: 'A-3', name: 'Desk', stock: 100, price: 420, addedOn: '2026-01-09' },
]`;

/** Where the example goes in the app, and an app that shows it in dark mode. */
const APPS = {
  react: {
    file: 'src/ProductsGrid.tsx',
    fence: 'tsx',
    app: {
      'src/App.tsx': `import { ProductsGrid } from './ProductsGrid';

const products = ${PRODUCTS};

export default function App() {
  return <ProductsGrid products={products} theme="dark" />;
}
`,
    },
  },
  vue: {
    file: 'src/ProductsGrid.vue',
    fence: 'vue',
    app: {
      'src/App.vue': `<script setup lang="ts">
import ProductsGrid from './ProductsGrid.vue';

const products = ${PRODUCTS};
</script>

<template>
  <ProductsGrid :products="products" theme="dark" />
</template>
`,
    },
  },
  angular: {
    file: 'src/app/products-grid.ts',
    fence: 'ts',
    app: {
      'src/app/app.html':
        '<app-products-grid [products]="products" theme="dark" />\n',
      'src/app/app.ts': `import { Component } from '@angular/core';

import { ProductsGrid } from './products-grid';

@Component({
  selector: 'app-root',
  imports: [ProductsGrid],
  templateUrl: './app.html',
})
export class App {
  protected readonly products = ${PRODUCTS};
}
`,
    },
  },
};

const { values: options, positionals } = parseArgs({
  allowPositionals: true,
  options: {
    // packages made with npm pack, instead of the published ones
    package: { type: 'string', multiple: true, default: [] },
  },
});
if (positionals.length !== 1) {
  console.error(
    'Usage: examples.mjs <a folder outside of this repo> [--package <tarball or folder of tarballs>]',
  );
  process.exit(2);
}
const out = path.resolve(positionals[0]);
let packages;
try {
  packages = localPackages(options.package);
  checkPackages(packages, Object.keys(APPS));
} catch (error) {
  console.error(error.message);
  process.exit(2);
}

const { chromium } = require('playwright');
const browser = await chromium.launch();
let failed = false;

for (const [framework, { file, fence, app }] of Object.entries(APPS)) {
  const folder = path.join(out, framework);
  const task = {
    framework,
    layers: [framework],
    orders: 'src/orders.ts',
    installed: true,
  };
  createWorkspace(task, folder, { skill: false, packages });
  const markdown = fs.readFileSync(
    path.join(REFERENCES, `${framework}.md`),
    'utf8',
  );
  const code = markdown.match(
    new RegExp(`^\`\`\`${fence}\\n([^]*?)^\`\`\``, 'm'),
  )[1];
  fs.writeFileSync(path.join(folder, file), code);
  for (const [name, content] of Object.entries(app)) {
    fs.writeFileSync(path.join(folder, name), content);
  }
  if (framework === 'angular') {
    const styles = markdown.match(/^```css\n([^]*?)^```/m)[1];
    fs.writeFileSync(path.join(folder, 'src/styles.css'), styles);
  }
  execFileSync('npm', ['run', 'build'], { cwd: folder, stdio: 'pipe' });

  const dist = path.join(
    folder,
    framework === 'angular' ? 'dist/orders-app/browser' : 'dist',
  );
  const server = await serve(dist, task);
  const page = await browser.newPage({
    viewport: { width: 1200, height: 800 },
    colorScheme: 'light',
    timezoneId: 'America/Los_Angeles',
  });
  const messages = [];
  page.on('pageerror', (error) => messages.push(error.message));
  page.on('console', (message) => {
    if (['error', 'warning'].includes(message.type())) {
      messages.push(message.text());
    }
  });
  await page.goto(server.url);
  await page.waitForSelector('.InfiniteColumnCell');
  await page.waitForTimeout(500);

  const cell = (column, row) =>
    page.locator(
      `.InfiniteColumnCell[data-column-id="${column}"][data-row-index="${row}"]`,
    );
  const sort = async (column) => {
    await page
      .locator(`[data-name="HeaderCell"][data-column-id="${column}"]`)
      .getByText(/./)
      .first()
      .click();
    await page.waitForTimeout(300);
  };
  const skus = async () => {
    const texts = [];
    for (const row of [0, 1, 2]) {
      texts.push((await cell('sku', row).innerText()).trim());
    }
    return texts.join(' ');
  };

  const found = {};
  found.height = Math.round(
    (await page.locator('.Infinite').first().boundingBox()).height,
  );
  found.price = (await cell('price', 1).innerText()).trim();
  found.date = (await cell('addedOn', 1).innerText()).trim();
  found.custom = await cell('name', 0).locator('strong').innerText();
  found.filters = await page
    .locator('[data-name="HeaderCell"] input[type="text"]')
    .count();
  found.checkboxes = await page
    .locator('.InfiniteColumnCell input[type="checkbox"]')
    .count();
  found.background = await page
    .locator('.Infinite')
    .first()
    .evaluate((node) => getComputedStyle(node).backgroundColor);
  await cell('stock', 0).dblclick();
  await page.locator('.InfiniteColumnCell input[type="text"]').fill('50');
  await page.keyboard.press('Enter');
  await page.waitForTimeout(300);
  await sort('stock');
  found.byStock = await skus();
  await sort('addedOn');
  found.byDate = await skus();
  found.messages = messages;

  const expected = {
    height: 560,
    price: '€1,249.00',
    date: 'Dec 24, 2025',
    custom: 'Lamp',
    filters: 1,
    checkboxes: 3,
    // 10, 50 (edited, a number), 100
    byStock: 'A-2 A-1 A-3',
    byDate: 'A-2 A-3 A-1',
    messages: [],
  };
  const wrong = Object.entries(expected).filter(
    ([name, value]) => JSON.stringify(found[name]) !== JSON.stringify(value),
  );
  const [r] = found.background.match(/[\d.]+/g).map(Number);
  if (r > 90) {
    wrong.push(['background', 'a dark color']);
  }
  console.log(
    `${wrong.length ? '✗' : '✓'} ${framework} (${installedSpec(
      folder,
      framework,
    )})`,
    ...wrong.map(
      ([name, value]) =>
        `\n  ${name}: ${JSON.stringify(found[name])}, not ${JSON.stringify(
          value,
        )}`,
    ),
  );
  failed ||= wrong.length > 0;
  await page.close();
  server.close();
}

await browser.close();
process.exit(failed ? 1 : 0);

/**
 * Copies the repo's README into the package being built
 * ($INFINITE_OUT_FOLDER). The README is written for the React package;
 * for the Vue package the hero banner, the framework name, the package
 * name and the docs links are swapped for the Vue ones, and the lines that
 * only apply to React are dropped.
 */
const fs = require('fs');
const path = require('path');

/** [from, to] pairs. Each `from` has to be in the README, so a README edit that drops one fails the build. */
const VUE_REPLACEMENTS = [
  [
    'alt="The React DataGrid built for speed"',
    'alt="The Vue DataGrid built for speed"',
  ],
  ['/hero/readme-banner-react.png', '/hero/readme-banner-vue.png'],
  ['for building React apps', 'for building Vue apps'],
  ['is a React DataGrid component', 'is a Vue DataGrid component'],
  [
    "Choosing a React DataGrid is a big decision. We've put together honest comparisons so you can see where Infinite Table fits — particularly if you value a component that feels native to React (hooks, controlled/uncontrolled props).",
    "Choosing a DataGrid is a big decision. We've put together honest comparisons so you can see where Infinite Table fits.",
  ],
  // MUI X Data Grid has no Vue version
  [
    '- [vs MUI X Data Grid](https://infinite-table.com/compare/mui-x-data-grid)\n',
    '',
  ],
  // the benchmark page measures the React grids; the Vue ones have their own benchmark
  [
    '[Benchmark: Infinite Table vs MUI X Data Grid, AG Grid and TanStack Table at 300k and 1M rows](https://infinite-table.com/benchmark)',
    '[Benchmark: Infinite Table vs TanStack Table, AG Grid, PrimeVue DataTable and Element Plus Table V2 at 300k and 1M rows](https://github.com/infinite-table/vue-datagrid-performance-comparison)',
  ],
  ['@infinite-table/infinite-react', '@infinite-table/infinite-vue'],
  // the Vue docs and the Vue home page
  ['https://infinite-table.com/docs', 'https://infinite-table.com/vue/docs'],
  [
    'https://infinite-table.com/llms.txt',
    'https://infinite-table.com/vue/llms.txt',
  ],
  [
    'href="https://infinite-table.com"',
    'href="https://infinite-table.com/vue"',
  ],
];

/** Angular: the same swaps, to the Angular banner, docs and home page. */
const ANGULAR_REPLACEMENTS = [
  [
    'alt="The React DataGrid built for speed"',
    'alt="The Angular DataGrid built for speed"',
  ],
  ['/hero/readme-banner-react.png', '/hero/readme-banner-angular.png'],
  ['for building React apps', 'for building Angular apps'],
  ['is a React DataGrid component', 'is an Angular DataGrid component'],
  [
    "Choosing a React DataGrid is a big decision. We've put together honest comparisons so you can see where Infinite Table fits — particularly if you value a component that feels native to React (hooks, controlled/uncontrolled props).",
    "Choosing a DataGrid is a big decision. We've put together honest comparisons so you can see where Infinite Table fits.",
  ],
  // MUI X Data Grid has no Angular version
  [
    '- [vs MUI X Data Grid](https://infinite-table.com/compare/mui-x-data-grid)\n',
    '',
  ],
  // the benchmark page measures the React grids; there is no Angular run yet
  [
    '- [Benchmark: Infinite Table vs MUI X Data Grid, AG Grid and TanStack Table at 300k and 1M rows](https://infinite-table.com/benchmark)\n',
    '',
  ],
  // the CSS goes in the app's global styles, not in a JS import
  [
    ' - you have to import the CSS file from the package.\n\n```js\nimport "@infinite-table/infinite-react/index.css"\n```',
    ". Add the CSS file from the package to your app's global styles, in the `styles` of the build options in `angular.json` or at the top of `src/styles.css`:\n\n```css\n@import '@infinite-table/infinite-angular/index.css';\n```",
  ],
  ['@infinite-table/infinite-react', '@infinite-table/infinite-angular'],
  // the Angular docs and the Angular home page
  [
    'https://infinite-table.com/docs',
    'https://infinite-table.com/angular/docs',
  ],
  [
    'https://infinite-table.com/llms.txt',
    'https://infinite-table.com/angular/llms.txt',
  ],
  [
    'href="https://infinite-table.com"',
    'href="https://infinite-table.com/angular"',
  ],
];

const outFolder = process.env.INFINITE_OUT_FOLDER;
if (!outFolder) {
  throw new Error('copyReadme: INFINITE_OUT_FOLDER is not set');
}

const framework =
  path.basename(outFolder) === 'dist-vue'
    ? 'vue'
    : path.basename(outFolder) === 'dist-angular'
    ? 'angular'
    : 'react';
let readme = fs.readFileSync(
  path.resolve(__dirname, '../../README.md'),
  'utf8',
);

const REPLACEMENTS = {
  vue: VUE_REPLACEMENTS,
  angular: ANGULAR_REPLACEMENTS,
  react: [],
};

{
  for (const [from, to] of REPLACEMENTS[framework]) {
    if (!readme.includes(from)) {
      throw new Error(`copyReadme: the README does not contain: ${from}`);
    }
    readme = readme.split(from).join(to);
  }
}

fs.writeFileSync(path.resolve(__dirname, '..', outFolder, 'README.md'), readme);

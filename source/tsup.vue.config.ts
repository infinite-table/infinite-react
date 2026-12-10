import { defineConfig, Format, Options } from 'tsup';

// @ts-ignore
import packageJSON from './package.json';

import fs from 'fs';
import path from 'path';

import { vanillaConfig } from './tsup-vanilla-extract-config';
import { frameworkResolvePlugin } from './framework-resolve-plugin';
import { packageEntryPoints, PUBLISHED_AT } from './build/package-manifest';

/**
 * Build config for @infinite-table/infinite-vue.
 *
 * Same single source tree as the React build (tsup.config.ts); the only
 * differences are:
 * - the framework resolve plugin prefers `.vue.tsx/.vue.ts` siblings
 * - the entry is the Vue public API (src/index.vue.tsx — lands in Phase 2)
 * - output goes to dist-vue with a package.json rewritten for the vue package
 *
 * Run with: tsup --config tsup.vue.config.ts
 *
 * Like the React package it has a development build next to the production
 * one: dev-bundle.tsup.vue.config.ts, see build/package-manifest.ts.
 */

const resolve = path.resolve;
const { dependencies } = packageJSON;

const OUT_DIR = 'dist-vue';
// the build the examples and their tests run on, see `define` below
const INFINITE_DEV = process.env.INFINITE_DEV === 'true';
const FORMATS: Format[] = ['cjs', 'esm'];

export const createTsupVueConfig = (development: boolean): Options => ({
  // index.vue.tsx is the Vue public API entry; the output is named `index`
  // so the generated package.json main/module fields (index.js / index.mjs)
  // resolve correctly.
  entry: { index: './src/index.vue.tsx' },

  tsconfig: './tsconfig.vue.json',
  outDir: OUT_DIR,
  splitting: false,
  sourcemap: false,
  format: FORMATS,
  minify: !development,
  bundle: true,
  clean: false,
  ...(development
    ? {
        outExtension: ({ format }) => ({
          js: format === 'cjs' ? '.dev.js' : '.dev.mjs',
        }),
      }
    : null),
  external: ['vue'],
  noExternal: Object.keys(dependencies),
  onSuccess: async () => {
    console.log('Files generated in ' + OUT_DIR + ' folder');

    const json: any = { ...packageJSON };

    const toDelete = [
      'devDependencies',
      'dependencies',
      'husky',
      'prettier',
      'files',
      'lint-staged',
      'scripts',
      'private',
      'config',
    ];
    toDelete.forEach((key) => delete json[key]);

    json.name = '@infinite-table/infinite-vue';
    json.description =
      'Infinite Table: a virtualized DataGrid for Vue with sorting, filtering, row grouping, pivoting, aggregations, tree data, master-detail, lazy loading and Excel export. Every feature is free with a "Powered by" footer link.';
    json.homepage = 'https://infinite-table.com/vue';
    json.keywords = [
      'vue',
      'infinite-table',
      'vue-table',
      'table',
      'datagrid',
      'data-grid',
      'pivot',
      'pivot-table',
      'tree-grid',
      'grouping',
      'virtualized',
      'excel-export',
      'vue-datagrid',
    ];
    Object.assign(json, packageEntryPoints);
    json.peerDependencies = { vue: '>=3.4' };
    json.publishedAt = PUBLISHED_AT;

    const content = JSON.stringify(json, null, 2);

    fs.writeFileSync(
      resolve(__dirname, OUT_DIR, 'package.json'),
      content,
      'utf8',
    );
    console.log('DONE building vue package.json with version ', json.version);
  },

  esbuildOptions: (options) => {
    options.define = {
      // the published package is a prod build; the examples/Playwright flow
      // needs the dev build (INFINITE_DEV=true) because test pages rely on
      // __DEV__-only hooks (e.g. globalThis.state set by the DataSource
      // reducer) - the React examples get this implicitly since they compile
      // the source with __DEV__ true
      __DEV__: JSON.stringify(INFINITE_DEV),
      __DEV_CHECKS__: JSON.stringify(development || INFINITE_DEV),
      __VERSION__: JSON.stringify(require('./package.json').version),
      __VERSION_TIMESTAMP__: JSON.stringify(PUBLISHED_AT),
    };
    // Vue siblings are written with Vue JSX; the shared React files never
    // enter this build (the entry graph only pulls shared TS + .vue siblings)
    options.jsx = 'automatic';
    options.jsxImportSource = 'vue';
  },
  esbuildPlugins: [frameworkResolvePlugin('vue'), vanillaConfig],
});

export default defineConfig(createTsupVueConfig(false));

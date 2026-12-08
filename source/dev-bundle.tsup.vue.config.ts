import { defineConfig } from 'tsup';

import { createTsupVueConfig } from './tsup.vue.config';

/**
 * The development build of the Vue package: index.dev.js / index.dev.mjs.
 * Counterpart of dev-bundle.tsup.config.ts.
 */
export default defineConfig(createTsupVueConfig(true));

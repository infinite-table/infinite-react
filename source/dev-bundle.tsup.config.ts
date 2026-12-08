import { defineConfig } from 'tsup';

import { createTsupConfig } from './tsup.config';

/**
 * The development build of the React package: index.dev.js / index.dev.mjs.
 *
 * Runs before the production build (the `esbuild` script), which then writes
 * the index.css and the package.json of the package.
 */
export default defineConfig(createTsupConfig(true));

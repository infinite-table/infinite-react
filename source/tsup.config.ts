import { defineConfig, Format, Options } from 'tsup';

// @ts-ignore
import packageJSON from './package.json';

import fs from 'fs';
import path from 'path';

const resolve = path.resolve;
const { config, dependencies } = packageJSON;

Object.freeze(packageJSON);

import { vanillaConfig } from './tsup-vanilla-extract-config';
import { frameworkResolvePlugin } from './framework-resolve-plugin';
import { packageEntryPoints, PUBLISHED_AT } from './build/package-manifest';

const FORMATS: Format[] = ['cjs', 'esm'];

/**
 * The React package: the production build (this file), or the development
 * build (dev-bundle.tsup.config.ts). See build/package-manifest.ts.
 */
export const createTsupConfig = (development: boolean): Options => ({
  entry: ['./src/index.tsx'],

  tsconfig: './tsconfig.build.json',
  outDir: config.outdir,
  splitting: false,
  sourcemap: false,
  format: FORMATS,
  // the development build is readable, and an app's own build minifies it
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
  external: ['react', 'react-dom'],
  /**
   * tsup is a LOT more aggresive than esbuild in terms of externalizing dependencies.
   * This is a workaround to prevent it from not bundling the dependencies that need to be included in the bundle.
   * That is tsup was not including the dependencies that are used in the codebase, so we need to prevent this behavior and instead
   * include all dependencies in the bundle.
   */
  noExternal: Object.keys(dependencies),
  onSuccess: async () => {
    console.log('Files generated in ' + config.outdir + ' folder');

    const json = { ...packageJSON };

    const toDelete = [
      'devDependencies',
      'dependencies',
      'husky',
      'prettier',
      'files',
      'lint-staged',
      'scripts',
      'private',
    ];
    toDelete.forEach((key) => delete json[key]);

    Object.assign(json, packageEntryPoints);
    json.publishedAt = PUBLISHED_AT;
    const content = JSON.stringify(json, null, 2);

    fs.writeFileSync(
      resolve(__dirname, config.outdir, 'package.json'),
      content,
      'utf8',
    );
    console.log('DONE building package.json with version ', json.version);
  },

  esbuildOptions: (options) => {
    options.define = {
      __DEV__: JSON.stringify(false),
      __DEV_CHECKS__: JSON.stringify(development),
      __VERSION__: JSON.stringify(require('./package.json').version),
      __VERSION_TIMESTAMP__: JSON.stringify(PUBLISHED_AT),
    };
  },
  esbuildPlugins: [frameworkResolvePlugin('react'), vanillaConfig],
});

export default defineConfig(createTsupConfig(false));

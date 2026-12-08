#!/usr/bin/env node
// Writes the two files that the `exports` map of the React and Vue packages
// points at (build/package-manifest.ts) and that no other step makes.
//
// Usage: node build/write-entry-points.mjs <dist | dist-vue>
//
// Runs after the types step, which deletes the type files in the folder first.

import fs from 'node:fs';
import path from 'node:path';

const outDir = process.argv[2] || process.env.INFINITE_OUT_FOLDER || 'dist';

// The types of the ES files: the same ones as for the CommonJS files, so a
// program that sees both has one set of types.
fs.writeFileSync(
  path.join(outDir, 'index.d.mts'),
  `export * from './index.js';\n`,
);

// `<package>/dev` for tools that don't read `exports`.
fs.mkdirSync(path.join(outDir, 'dev'), { recursive: true });
fs.writeFileSync(
  path.join(outDir, 'dev', 'package.json'),
  JSON.stringify(
    {
      main: '../index.dev.js',
      module: '../index.dev.mjs',
      typings: '../index.d.ts',
    },
    null,
    2,
  ) + '\n',
);

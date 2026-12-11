#!/usr/bin/env node
// Writes the files that the `exports` map of the React and Vue packages
// points at (build/package-manifest.ts) and that no other step makes.
//
// Usage: node build/write-entry-points.mjs <dist | dist-vue>
//
// Runs after the types step, which deletes the type files in the folder first,
// and after the themes are built.

import fs from 'node:fs';
import path from 'node:path';

const outDir = process.argv[2] || process.env.INFINITE_OUT_FOLDER || 'dist';

// The types of the ES files: the same ones as for the CommonJS files, so a
// program that sees both has one set of types.
fs.writeFileSync(
  path.join(outDir, 'index.d.mts'),
  `export * from './index.js';\n`,
);

// What Node loads: the development build when NODE_ENV is "development",
// which Vite and Next.js set while you develop. They leave the packages of a
// server render to Node, which doesn't know the "development" condition.
// The form of React's own file for Node:
// - an if, not a ternary: Node finds the names an ES module can import in
//   `module.exports = require(...)` statements, not in expressions;
// - `process.env.NODE_ENV` in the condition, not in a variable: a bundler
//   that gets here replaces it and leaves the other build out.
// (Deno reads NODE_ENV only with --allow-env, as for React and Vue.)
fs.writeFileSync(
  path.join(outDir, 'index.node.js'),
  `'use strict';
// Node loads this file: it picks the build by NODE_ENV. With
// --conditions=development Node loads index.dev.js directly.
if (process.env.NODE_ENV === 'development') {
  module.exports = require('./index.dev.js');
} else {
  module.exports = require('./index.js');
}
`,
);

// An empty declaration for each CSS file, which the `exports` map gives
// TypeScript (package-manifest.ts): `import '<package>/index.css'` is an error
// since TypeScript 6 when it finds none.
for (const file of [
  'index.css',
  ...fs
    .readdirSync(path.join(outDir, 'theme'))
    .filter((name) => name.endsWith('.css'))
    .map((name) => `theme/${name}`),
]) {
  fs.writeFileSync(path.join(outDir, `${file}.d.ts`), 'export {};\n');
}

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

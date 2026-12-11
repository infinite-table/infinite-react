#!/usr/bin/env node
// Checks the entry points of a built React or Vue package
// (build/package-manifest.ts): what its users load, in production and while
// they develop.
//
// Usage: node build/check-package.mjs <dist | dist-vue>
//
// - every path that resolves gives the file it should, for `import` and
//   `require`, with and without the "development" condition, and Node loads
//   the development build when NODE_ENV is "development";
// - the production files have none of the development-only messages, the
//   development files have all of them;
// - an app that imports the grid and also uses a CommonJS library that
//   requires it gets ONE copy of the grid (with two the contexts don't match
//   and it crashes), in Node and in bundles;
// - both builds export the same names and render the same HTML: the server may
//   run the production build while the browser runs the development one;
// - a warning prints with the development build, and not with the other;
// - the type bundle compiles in apps that type-check their dependencies
//   (`skipLibCheck: false`), for `import` and for `require`, and every value
//   in it is exported by the files;
// - TypeScript finds the CSS files that apps import (TS2882 since
//   TypeScript 6);
// - the README has the notes for coding agents at the end of its "Coding
//   agents" section, and the type files start with them
//   (build/agent-context.cjs).
//
// Runs as a step of `build` and `build:vue`. The Angular package has one file
// and its own checks: check-angular-package.cjs.

import { build as esbuild } from 'esbuild';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

import agentContext from './agent-context.cjs';
import getDevOnlyStrings from './dev-only-strings.cjs';

const devOnlyStrings = getDevOnlyStrings({ angular: false });

const sourceRoot = path.resolve(
  path.dirname(fileURLToPath(import.meta.url)),
  '..',
);
const packageDir = path.resolve(
  sourceRoot,
  process.argv[2] || process.env.INFINITE_OUT_FOLDER || 'dist',
);
const pkg = JSON.parse(
  fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'),
);
const isVue = pkg.name === '@infinite-table/infinite-vue';

const problems = [];
const check = (ok, problem) => {
  if (!ok) problems.push(problem);
};
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

// ---- an app that has the package installed

const app = fs.mkdtempSync(path.join(os.tmpdir(), 'infinite-package-check-'));
process.on('exit', () => fs.rmSync(app, { recursive: true, force: true }));
const inApp = (file) => path.join(app, file);
const write = (file, content) => {
  fs.mkdirSync(path.dirname(inApp(file)), { recursive: true });
  fs.writeFileSync(inApp(file), content);
};

// a copy, not a link: bundlers and Node would follow a link to the build
// folder, where the package isn't in a node_modules any more
fs.cpSync(packageDir, inApp(`node_modules/${pkg.name}`), { recursive: true });
// the framework comes from source/node_modules, with its own dependencies
for (const name of isVue
  ? ['vue', '@vue']
  : ['react', 'react-dom', '@types/react', '@types/react-dom']) {
  fs.mkdirSync(path.dirname(inApp(`node_modules/${name}`)), {
    recursive: true,
  });
  fs.symlinkSync(
    fs.realpathSync(path.join(sourceRoot, 'node_modules', name)),
    inApp(`node_modules/${name}`),
    'dir',
  );
}

function node(file, { development = false, env } = {}) {
  const { NODE_ENV, ...processEnv } = process.env;
  return execFileSync(
    process.execPath,
    [...(development ? ['--conditions=development'] : []), inApp(file)],
    {
      cwd: app,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'pipe'],
      // no NODE_ENV unless a case sets one
      env: { ...processEnv, ...env },
    },
  );
}

// ---- 1. what resolves to what

// no tool complains about a missing file until someone imports it
const targets = (value) =>
  typeof value === 'string' ? [value] : Object.values(value).flatMap(targets);
for (const target of new Set([
  ...['main', 'module', 'typings'].map((field) => pkg[field]),
  ...targets(pkg.exports),
])) {
  check(
    target.includes('*') || fs.existsSync(path.join(packageDir, target)),
    `package.json points at ${target}, which is not in the package`,
  );
}

const CSS = ['index.css'].concat(
  fs.readdirSync(path.join(packageDir, 'theme')).map((file) => `theme/${file}`),
);
const DEEP = [
  'index.js',
  'index.mjs',
  'index.d.ts',
  'package.json',
  'README.md',
];

/**
 * specifier -> [file without conditions, file with --conditions=development]
 * in Node. index.node.js loads one of the builds, by NODE_ENV: section 4.
 */
const NODE_FILES = {
  '': ['index.node.js', 'index.dev.js'],
  '/index': ['index.node.js', 'index.dev.js'],
  '/dev': ['index.dev.js', 'index.dev.js'],
  ...Object.fromEntries(
    [...CSS, ...DEEP].map((file) => [`/${file}`, [file, file]]),
  ),
};

write(
  'resolve.mjs',
  `import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
const require = createRequire(import.meta.url);
const tryTo = (get) => { try { return get(); } catch (error) { return error.code || error.message; } };
console.log(JSON.stringify(${JSON.stringify(
    Object.keys(NODE_FILES),
  )}.map((path) => {
  const specifier = ${JSON.stringify(pkg.name)} + path;
  return [
    tryTo(() => fileURLToPath(import.meta.resolve(specifier))),
    tryTo(() => require.resolve(specifier)),
  ];
})));
`,
);
for (const development of [false, true]) {
  const resolved = JSON.parse(node('resolve.mjs', { development }));
  Object.entries(NODE_FILES).forEach(([specifier, files], index) => {
    const expected = files[development ? 1 : 0];
    const found = resolved[index].map((file) =>
      path.isAbsolute(file)
        ? path
            .relative(fs.realpathSync(inApp(`node_modules/${pkg.name}`)), file)
            .split(path.sep)
            .join('/')
        : file,
    );
    check(
      found[0] === expected && found[1] === expected,
      `${pkg.name}${specifier} in Node${
        development ? ' with --conditions=development' : ''
      }: import gives ${found[0]}, require gives ${
        found[1]
      }, both should give ${expected}`,
    );
  });
}

// ---- 2. the development-only code is where it should be

const FILES = {
  production: ['index.mjs', 'index.js'],
  development: ['index.dev.mjs', 'index.dev.js'],
};
for (const [kind, files] of Object.entries(FILES)) {
  for (const file of files) {
    const code = fs.readFileSync(path.join(packageDir, file), 'utf8');
    for (const text of devOnlyStrings) {
      check(
        code.includes(text) === (kind === 'development'),
        kind === 'development'
          ? `${file} doesn't have "${text}": is it still in the source? (build/dev-only-strings.cjs)`
          : `${file} has the development-only message "${text}"`,
      );
    }
    check(
      !/__DEV(_CHECKS)?__/.test(code),
      `${file} still has a build flag in it (__DEV__ or __DEV_CHECKS__)`,
    );
    // it would throw in a browser without a bundler
    check(!code.includes('process.env'), `${file} reads process.env`);
  }
}

// ---- 3. the same names

write(
  'names.mjs',
  `const names = async (file) => Object.keys(await import('./node_modules/${
    pkg.name
  }/' + file))
  .filter((name) => !['default', 'module.exports', '__esModule'].includes(name)).sort();
const all = {};
for (const file of ${JSON.stringify([
    ...FILES.production,
    ...FILES.development,
    // Node finds the names of a CommonJS file in it: here they are in
    // the file it requires
    'index.node.js',
  ])}) all[file] = await names(file);
console.log(JSON.stringify(all));
process.exit(0);
`,
);
const names = JSON.parse(node('names.mjs'));
for (const file of Object.keys(names)) {
  check(
    names[file].length > 0 && same(names[file], names['index.mjs']),
    `${file} and index.mjs don't export the same names: ${names[file]
      .concat(names['index.mjs'])
      .filter(
        (name) =>
          !names[file].includes(name) || !names['index.mjs'].includes(name),
      )
      .join(', ')}`,
  );
}

// ---- 4. one copy, the same HTML, and a warning that prints

// a library published as CommonJS that is built on the grid
write(
  'node_modules/cjs-library/package.json',
  JSON.stringify({ name: 'cjs-library', version: '1.0.0', main: 'index.js' }),
);
write(
  'node_modules/cjs-library/index.js',
  `const { DataSource, InfiniteTable } = require(${JSON.stringify(pkg.name)});
module.exports = { DataSource, InfiniteTable };
`,
);

// the DataSource of the library around the InfiniteTable of the app: it only
// renders when both come from one copy
const render = isVue
  ? `import { createSSRApp, h } from 'vue';
import { renderToString } from 'vue/server-renderer';
const render = (Source, Table, props) =>
  renderToString(createSSRApp({ render: () => h(Source, { data, primaryKey: 'id' }, { default: () => h(Table, props) }) }));
`
  : `import * as React from 'react';
import { renderToString } from 'react-dom/server';
const render = async (Source, Table, props) =>
  renderToString(React.createElement(Source, { data, primaryKey: 'id' }, React.createElement(Table, props)));
`;
write(
  'app.mjs',
  `${render}
import { DataSource, InfiniteTable } from '${pkg.name}';
import library from 'cjs-library';

const data = [{ id: 1, name: 'Ada' }, { id: 2, name: 'Grace' }];
const columns = { id: { field: 'id' }, name: { field: 'name', columnGroup: 'person' } };
const warnings = [];
console.warn = (...args) => warnings.push(args.join(' '));
const result = {
  oneCopy: library.DataSource === DataSource && library.InfiniteTable === InfiniteTable,
};
try {
  result.html = [
    await render(library.DataSource, InfiniteTable, { columns, columnGroups: { person: { header: 'Person' } } }),
    // a group in a group that doesn't exist: the development build says so
    await render(DataSource, InfiniteTable, { columns, columnGroups: { person: { header: 'Person', columnGroup: 'missing' } } }),
  ];
} catch (error) {
  result.error = error.message;
}
result.warned = warnings.some((text) => text.includes('COL011: the column group "person" is in the column group "missing"'));
console.log('RESULT' + JSON.stringify(result));
process.exit(0);
`,
);

const runApp = (file, options) => {
  const line = node(file, options)
    .split('\n')
    .find((text) => text.startsWith('RESULT'));
  return JSON.parse(line.slice('RESULT'.length));
};

async function bundle(label, options) {
  const outfile = inApp(`out/${label.replace(/\W+/g, '-')}.mjs`);
  const { metafile } = await esbuild({
    absWorkingDir: app,
    entryPoints: ['app.mjs'],
    outfile,
    bundle: true,
    format: 'esm',
    metafile: true,
    logLevel: 'error',
    // the framework stays out of it: this is about the copies of the grid
    external: ['react', 'react-dom', 'react-dom/*', 'vue', 'vue/*'],
    banner: {
      js: `import { createRequire as __createRequire } from 'node:module'; const require = __createRequire(import.meta.url);`,
    },
    ...options,
  });
  return {
    outfile: path.relative(app, outfile),
    grid: Object.keys(metafile.inputs)
      .filter((file) => file.includes(`node_modules/${pkg.name}/`))
      .map((file) => file.split(`node_modules/${pkg.name}/`)[1]),
  };
}

const browser = {
  platform: 'browser',
  mainFields: ['browser', 'module', 'main'],
};
const CASES = [
  { label: 'Node', development: false },
  { label: 'Node, --conditions=development', development: true, node: true },
  // what Vite and Next.js set while you develop, and leave the packages of a
  // server render to Node
  {
    label: 'Node, NODE_ENV=development',
    development: true,
    env: { NODE_ENV: 'development' },
  },
  {
    label: 'Node, NODE_ENV=production',
    development: false,
    env: { NODE_ENV: 'production' },
  },
  {
    label: 'a production bundle',
    development: false,
    file: 'index.mjs',
    esbuild: { ...browser, minify: true },
  },
  {
    label: 'a development bundle',
    development: true,
    file: 'index.dev.mjs',
    // what Vite, webpack, Next.js… set by themselves in development
    esbuild: { ...browser, conditions: ['development', 'module'] },
  },
  {
    label: 'a production bundle for a server',
    development: false,
    file: 'index.mjs',
    esbuild: { platform: 'node', minify: true },
  },
  {
    label: 'a development bundle for a server',
    development: true,
    file: 'index.dev.mjs',
    esbuild: { platform: 'node', conditions: ['development', 'module'] },
  },
  // a bundler that knows neither condition gets what Node gets, and has to
  // leave the other build out
  {
    label: 'a production bundle for a server, without "module"',
    development: false,
    file: ['index.node.js', 'index.js'],
    esbuild: {
      platform: 'node',
      conditions: [],
      minify: true,
      define: { 'process.env.NODE_ENV': '"production"' },
    },
  },
  {
    label: 'a development bundle for a server, without "module"',
    development: true,
    file: ['index.node.js', 'index.dev.js'],
    esbuild: {
      platform: 'node',
      conditions: [],
      define: { 'process.env.NODE_ENV': '"development"' },
    },
  },
];

let expectedHtml;
for (const {
  label,
  development,
  file,
  node: inNode,
  env,
  esbuild: options,
} of CASES) {
  let entry = 'app.mjs';
  if (options) {
    const result = await bundle(label, options);
    entry = result.outfile;
    const files = [].concat(file);
    check(
      same([...result.grid].sort(), [...files].sort()),
      `${label} has ${
        result.grid.join(' + ') || 'no grid'
      } in it, expected ${files.join(' + ')} only`,
    );
  }
  const result = runApp(entry, { development: !!inNode, env });
  check(
    result.oneCopy,
    `${label}: import and require give two copies of the grid`,
  );
  check(!result.error, `${label}: the grid doesn't render: ${result.error}`);
  check(
    result.warned === development,
    `${label}: the warning about a missing column group was ${
      result.warned ? '' : 'not '
    }printed`,
  );
  if (result.html) {
    expectedHtml ??= result.html;
    check(
      result.html.every((html) => html.length > 500),
      `${label}: the rendered HTML is almost empty`,
    );
    check(
      same(result.html, expectedHtml),
      `${label} renders other HTML than the production build in Node`,
    );
  }
}

// ---- 5. the types compile with skipLibCheck: false

// Many apps check the types of their dependencies too. A type that
// TypeScript infers can be printed in full in the type bundle, with type
// parameters that are out of scope there: write such types out in the source
const ts = createRequire(import.meta.url)('typescript');
const consumer = `import { DataSource, InfiniteTable } from '${pkg.name}';
import type { InfiniteTablePropColumns } from '${pkg.name}';
import * as grid from '${pkg.name}';
${CSS.filter((file) => file.endsWith('.css'))
  .map((file) => `import '${pkg.name}/${file}';`)
  .join('\n')}
type Person = { id: number; name: string };
export const columns: InfiniteTablePropColumns<Person> = { name: { field: 'name' } };
export const components = [DataSource, InfiniteTable];
export { grid };
`;
write('types/consumer.mts', consumer);
write('types/consumer.cts', consumer);
const TYPE_CASES = [
  {
    label: 'import, moduleResolution: bundler',
    file: 'types/consumer.mts',
    options: {
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
    },
  },
  {
    label: 'require, moduleResolution: nodenext',
    file: 'types/consumer.cts',
    options: {
      module: ts.ModuleKind.NodeNext,
      moduleResolution: ts.ModuleResolutionKind.NodeNext,
    },
  },
];
for (const { label, file, options } of TYPE_CASES) {
  const program = ts.createProgram([inApp(file)], {
    noEmit: true,
    strict: true,
    skipLibCheck: false,
    target: ts.ScriptTarget.ES2022,
    lib: ['lib.es2022.d.ts', 'lib.dom.d.ts'],
    // no ambient @types packages: only what the package imports
    types: [],
    // the default since TypeScript 6: a side-effect import of a file without
    // types, such as a CSS file, is an error
    noUncheckedSideEffectImports: true,
    ...options,
  });
  const diagnostics = ts.getPreEmitDiagnostics(program);

  // a value in the types that the files don't export: the app compiles, and
  // reads undefined when it runs
  const checker = program.getTypeChecker();
  const namespace = program
    .getSourceFile(inApp(file))
    .statements.map((statement) => statement.importClause?.namedBindings)
    .find((bindings) => bindings && ts.isNamespaceImport(bindings)).name;
  const missing = checker
    .getPropertiesOfType(
      checker.getTypeOfSymbolAtLocation(
        checker.getSymbolAtLocation(namespace),
        namespace,
      ),
    )
    .map((symbol) => symbol.name)
    .filter((name) => name !== 'default' && !names['index.mjs'].includes(name));
  check(
    missing.length === 0,
    `the types have values that the package doesn't export (${label}): ${missing.join(
      ', ',
    )}`,
  );

  check(
    diagnostics.length === 0,
    `the types don't compile with skipLibCheck: false (${label}), ${
      diagnostics.length
    } errors:\n${diagnostics
      .slice(0, 5)
      .map((diagnostic) => {
        const where = diagnostic.file
          ? `${path.relative(
              fs.realpathSync(app),
              fs.realpathSync(diagnostic.file.fileName),
            )}(${
              diagnostic.file.getLineAndCharacterOfPosition(diagnostic.start)
                .line + 1
            }): `
          : '';
        return `      ${where}${ts.flattenDiagnosticMessageText(
          diagnostic.messageText,
          ' ',
        )}`;
      })
      .join('\n')}`,
  );
}

// ---- 6. what a coding agent reads first: the README and the types

for (const problem of agentContext.checkAgentContext(packageDir)) {
  check(false, problem);
}

// ----

const folder = path.relative(sourceRoot, packageDir);
if (problems.length) {
  console.error(
    `${folder}: the package is not right for its users:\n` +
      problems.map((problem) => `  - ${problem}`).join('\n'),
  );
  process.exit(1);
}
console.log(
  `${folder}: ${Object.keys(NODE_FILES).length} paths resolve, ` +
    `${devOnlyStrings.length} development-only messages in the development build only, ` +
    `one copy of the grid and the same HTML in ${CASES.length} setups, ` +
    `the types compile with skipLibCheck: false and their values are exported, ` +
    `the CSS imports type-check, ` +
    `the notes for agents in the README and at the top of the types.`,
);

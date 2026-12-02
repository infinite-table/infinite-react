/**
 * Checks the export functions of a built package:
 * - the type bundle declares exportToExcel, exportToCsv and getExportData,
 *   and the export-types-check consumer (both forms of every function, the
 *   options shipped so far, the docs recipes) compiles against it;
 * - the JavaScript entry exports the three names.
 *
 * Usage: node check-export-types.cjs <dist | dist-vue | dist-angular>
 * Runs as a step of `build`, `build:vue` and `build:angular`.
 */
const fs = require('fs');
const path = require('path');
const ts = require('typescript');

const folder = process.argv[2] || process.env.INFINITE_OUT_FOLDER || 'dist';
const outFolder = path.resolve(__dirname, folder);
const pkg = JSON.parse(
  fs.readFileSync(path.join(outFolder, 'package.json'), 'utf8'),
);
const NAMES = ['exportToExcel', 'exportToCsv', 'getExportData'];

const dtsFile = path.join(outFolder, 'index.d.ts');
const problems = [];

const dts = fs.readFileSync(dtsFile, 'utf8');
for (const name of NAMES) {
  if (!new RegExp(`\\b${name}\\b`).test(dts)) {
    problems.push(
      `${path.relative(__dirname, dtsFile)} doesn't declare ${name}`,
    );
  }
}

// the JavaScript entry: the ESM file of the package
let jsFile = path.join(outFolder, pkg.module || 'index.mjs');
if (pkg.exports && pkg.exports['.'] && pkg.exports['.'].default) {
  jsFile = path.join(outFolder, pkg.exports['.'].default);
}
const js = fs.readFileSync(jsFile, 'utf8');
for (const name of NAMES) {
  // `export { x as exportToCsv }` or `export { exportToCsv }`
  if (!new RegExp(`(?:as\\s+${name}\\b|[{,]\\s*${name}\\s*[,}])`).test(js)) {
    problems.push(`${path.relative(__dirname, jsFile)} doesn't export ${name}`);
  }
}

const consumer = path.resolve(__dirname, 'export-types-check', 'consumer.ts');
const program = ts.createProgram([consumer], {
  noEmit: true,
  strict: true,
  skipLibCheck: true,
  target: ts.ScriptTarget.ES2022,
  module: ts.ModuleKind.ESNext,
  moduleResolution: ts.ModuleResolutionKind.Bundler,
  lib: ['lib.es2022.d.ts', 'lib.dom.d.ts', 'lib.dom.iterable.d.ts'],
  types: [],
  paths: {
    '@infinite-table/export-under-test': [dtsFile],
  },
});
const diagnostics = ts.getPreEmitDiagnostics(program);
if (diagnostics.length) {
  console.error(
    ts.formatDiagnosticsWithColorAndContext(diagnostics, {
      getCanonicalFileName: (fileName) => fileName,
      getCurrentDirectory: () => __dirname,
      getNewLine: () => '\n',
    }),
  );
  problems.push(
    `export-types-check/consumer.ts doesn't compile against ${path.relative(
      __dirname,
      dtsFile,
    )}`,
  );
}

if (problems.length) {
  console.error(
    `${pkg.name}: the export functions check failed:\n  - ${problems.join(
      '\n  - ',
    )}`,
  );
  process.exit(1);
}
console.log(
  `${pkg.name}: the export functions are exported and their types compile (export-types-check/consumer.ts).`,
);

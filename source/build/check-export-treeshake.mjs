#!/usr/bin/env node
// Checks that apps which don't import the export functions ship none of the
// export code, and prints what the export functions cost.
//
// Usage: node build/check-export-treeshake.mjs <built package folder>
//   (dist, dist-vue or dist-angular)
//
// For each fixture app (grid only, grid + exportToExcel, grid + exportToCsv)
// it bundles a production build with esbuild (all three packages) and Rollup
// through vite (React and Vue), and looks for one marker string per export
// module in the output.

import { build as esbuild } from 'esbuild';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';

const here = path.dirname(fileURLToPath(import.meta.url));
const sourceRoot = path.resolve(here, '..');

const folderArg = process.argv[2] || process.env.INFINITE_OUT_FOLDER || 'dist';
const packageDir = path.resolve(sourceRoot, folderArg);

if (!fs.existsSync(path.join(packageDir, 'package.json'))) {
  console.error(`check-export-treeshake: no built package in ${packageDir}`);
  process.exit(1);
}

const pkg = JSON.parse(
  fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'),
);
const isAngular = pkg.name === '@infinite-table/infinite-angular';
const isVue = pkg.name === '@infinite-table/infinite-vue';

function entryFile() {
  if (isAngular) {
    const exp = pkg.exports && pkg.exports['.'];
    const file = (exp && (exp.default || exp.import)) || pkg.module;
    return path.resolve(packageDir, file);
  }
  return path.resolve(packageDir, pkg.module || 'index.mjs');
}

const entry = entryFile();

// One natural string per export module. The xlsx markers are produced only
// in modules the CSV path never imports.
const XLSX_MARKERS = ['[Content_Types].xml'];
const SHARED_MARKERS = ['InfiniteTableExportError'];
const CSV_MARKERS = ['text/csv;charset=utf-8'];

const gridImports = ['InfiniteTable', 'DataSource'];

const fixtures = {
  grid: gridImports,
  gridExcel: [...gridImports, 'exportToExcel'],
  gridCsv: [...gridImports, 'exportToCsv'],
  excelOnly: ['exportToExcel'],
};

const externals = [
  'react',
  'react-dom',
  'react/jsx-runtime',
  'react-dom/client',
  'vue',
  '@angular/core',
  '@angular/common',
  '@angular/core/*',
  '@angular/common/*',
  'rxjs',
  'rxjs/*',
  'tslib',
];

const tmp = fs.mkdtempSync(
  path.join(os.tmpdir(), 'infinite-export-treeshake-'),
);

function writeFixture(name, names) {
  const file = path.join(tmp, `${name}.mjs`);
  const code =
    `import { ${names.join(', ')} } from ${JSON.stringify(entry)};\n` +
    `globalThis.__keep = [${names.join(', ')}];\n`;
  fs.writeFileSync(file, code);
  return file;
}

async function bundleWithEsbuild(file) {
  const result = await esbuild({
    entryPoints: [file],
    bundle: true,
    minify: true,
    format: 'esm',
    platform: 'browser',
    write: false,
    external: externals,
    logLevel: 'silent',
    define: { 'process.env.NODE_ENV': '"production"' },
  });
  return result.outputFiles[0].text;
}

async function bundleWithRollup(file) {
  let vite;
  try {
    vite = await import('vite');
  } catch {
    return undefined;
  }
  const output = await vite.build({
    configFile: false,
    logLevel: 'silent',
    root: tmp,
    build: {
      write: false,
      minify: false,
      lib: { entry: file, formats: ['es'], fileName: 'out' },
      rollupOptions: {
        external: (id) =>
          externals.some((e) =>
            e.endsWith('/*') ? id.startsWith(e.slice(0, -1)) : id === e,
          ),
      },
    },
  });
  const outputs = Array.isArray(output) ? output : [output];
  return outputs
    .flatMap((o) => o.output || [])
    .filter((chunk) => chunk.type === 'chunk')
    .map((chunk) => chunk.code)
    .join('\n');
}

function gzipSize(text) {
  return zlib.gzipSync(Buffer.from(text), { level: 9 }).length;
}

const failures = [];

function expectMarkers(bundler, name, text, { present = [], absent = [] }) {
  for (const m of present) {
    if (!text.includes(m)) {
      failures.push(
        `${bundler} ${name}: expected the marker ${JSON.stringify(m)}`,
      );
    }
  }
  for (const m of absent) {
    if (text.includes(m)) {
      failures.push(
        `${bundler} ${name}: the marker ${JSON.stringify(
          m,
        )} should have been dropped`,
      );
    }
  }
}

const allMarkers = [...XLSX_MARKERS, ...SHARED_MARKERS, ...CSV_MARKERS];

const files = Object.fromEntries(
  Object.entries(fixtures).map(([name, names]) => [
    name,
    writeFixture(name, names),
  ]),
);

const sizes = {};
for (const [name, file] of Object.entries(files)) {
  const text = await bundleWithEsbuild(file);
  sizes[name] = gzipSize(text);
  if (name === 'grid') {
    expectMarkers('esbuild', name, text, { absent: allMarkers });
  } else if (name === 'gridExcel') {
    expectMarkers('esbuild', name, text, {
      present: [...XLSX_MARKERS, ...SHARED_MARKERS],
      absent: CSV_MARKERS,
    });
  } else if (name === 'gridCsv') {
    expectMarkers('esbuild', name, text, {
      present: [...CSV_MARKERS, ...SHARED_MARKERS],
      absent: XLSX_MARKERS,
    });
  }
}

if (!isAngular) {
  for (const name of ['grid', 'gridExcel', 'gridCsv']) {
    const text = await bundleWithRollup(files[name]);
    if (text === undefined) {
      console.warn(
        'check-export-treeshake: vite is not installed, Rollup skipped',
      );
      break;
    }
    if (name === 'grid') {
      expectMarkers('rollup', name, text, { absent: allMarkers });
    } else if (name === 'gridExcel') {
      expectMarkers('rollup', name, text, {
        present: [...XLSX_MARKERS, ...SHARED_MARKERS],
        absent: CSV_MARKERS,
      });
    } else {
      expectMarkers('rollup', name, text, {
        present: [...CSV_MARKERS, ...SHARED_MARKERS],
        absent: XLSX_MARKERS,
      });
    }
  }
}

fs.rmSync(tmp, { recursive: true, force: true });

const kb = (n) => `${(n / 1024).toFixed(1)} kB`;
console.log(
  `export cost (${pkg.name}, esbuild, minified + gzip): ` +
    `exportToExcel ${kb(sizes.gridExcel - sizes.grid)}, ` +
    `exportToCsv ${kb(sizes.gridCsv - sizes.grid)}, ` +
    `exportToExcel alone ${kb(sizes.excelOnly)} (grid only: ${kb(sizes.grid)})`,
);

const budgetFile = path.join(here, 'export-bundle-budget.json');
if (fs.existsSync(budgetFile)) {
  const budgets = JSON.parse(fs.readFileSync(budgetFile, 'utf8'));
  const budget = budgets[isAngular ? 'angular' : isVue ? 'vue' : 'react'];
  if (budget) {
    const excel = sizes.gridExcel - sizes.grid;
    const csv = sizes.gridCsv - sizes.grid;
    if (budget.exportToExcel && excel > budget.exportToExcel) {
      failures.push(
        `exportToExcel costs ${excel} bytes gzip, over its budget of ${budget.exportToExcel}`,
      );
    }
    if (budget.exportToCsv && csv > budget.exportToCsv) {
      failures.push(
        `exportToCsv costs ${csv} bytes gzip, over its budget of ${budget.exportToCsv}`,
      );
    }
  }
}

if (failures.length) {
  console.error('check-export-treeshake failed:\n  ' + failures.join('\n  '));
  process.exit(1);
}
console.log(`check-export-treeshake: ${pkg.name} ok`);

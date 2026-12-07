// Rewrites the sample files in this folder. From source/:
//
//   node test/xlsx-check/samples/update.mjs
//
// Every sample is a fixture a test saves when EXPORT_FIXTURES_DIR is set
// (see ../README.md): this script runs those tests and copies the fixtures
// named below.
// 1. The jest specs of the writer and the export (no browser).
// 2. The Playwright specs of the export test pages, in the React project.
//    They need the examples app running (`npm run dev` in examples/);
//    without it the page samples are left as they are.
// 3. A picture of each file as LibreOffice opens it (libreoffice.png), when
//    soffice is found (SOFFICE, the PATH, or /Applications on macOS).
//
// Only the generated files are replaced: an excel.png added by hand stays.
// The .xlsx files differ on every run in their creation date only.
import { execFileSync, spawnSync } from 'node:child_process';
import { cpSync, existsSync, mkdirSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, '..', '..', '..');
const examples = join(source, '..', 'examples');

// fixture name -> what it shows. From the jest specs:
export const SAMPLES = {
  'pipeline-flat-column-groups':
    'a flat grid with column groups: merged header cells, a frozen pane, AutoFilter',
  'number-formats': 'number and date formats, Excel codes and Intl options',
  'tricky-values': 'NaN, Infinity, invalid dates, big integers, long text',
  formulas: 'formulas returned from the cell callback, with cached values',
  hyperlinks: 'links to web pages and into the workbook',
  'header-user-styles': 'styles returned from the cell and header callbacks',
  outline:
    'a grouped grid as an Excel outline, with SUBTOTAL formulas and a collapsed group',
  'pipeline-outline': 'a grouped grid with its Grand Total row',
  'native-pivot-off': 'a pivoted grid as fixed cells (the default)',
  'native-pivot-basic':
    'a pivoted grid as a native PivotTable over a Data sheet',
  'native-pivot-reducers':
    'a native PivotTable with four value fields (sum, average, count, max)',
  'native-pivot-deep':
    'a native PivotTable with three group levels and two pivot levels',
};

// From the Playwright specs (examples/src/pages/tests/export/<page>.spec.ts),
// with page.png: the page when the test exported it.
export const PAGE_SAMPLES = {
  'page-flat': 'tests/export/flat: a flat grid',
  'page-column-groups': 'tests/export/column-groups: nested column groups',
  'page-grouped': 'tests/export/grouped: two group levels, one group collapsed',
  'page-tree': 'tests/export/tree: a tree grid with a collapsed node',
  'page-column-props':
    'tests/export/column-props: a grouped grid whose columns set their own number format, value and style for the file',
  'page-pivot-small':
    'tests/export/pivot-small: twelve developers, two group levels, one pivot field, the middle stack collapsed, as fixed cells',
  'page-pivot-small-pivot-table':
    'tests/export/pivot-small: the same grid as a native PivotTable, with the collapsed stack as a collapsed item',
  'page-pivot-complex':
    'tests/export/pivot-complex: the 10k developers, three group levels, two pivot levels, three reducers, collapsed groups, as fixed cells',
  'page-pivot-complex-pivot-table':
    'tests/export/pivot-complex: the same grid as a native PivotTable',
};

const GENERATED = ['expected.json', 'page.png'];

function copySample(from, name) {
  const target = join(here, name);
  mkdirSync(target, { recursive: true });
  for (const file of [`${name}.xlsx`, ...GENERATED]) {
    if (existsSync(join(from, name, file))) {
      cpSync(join(from, name, file), join(target, file));
    }
  }
}

const out = mkdtempSync(join(tmpdir(), 'export-samples-'));
const env = { ...process.env, EXPORT_FIXTURES_DIR: out };
try {
  execFileSync(
    'npx',
    [
      'jest',
      'src/utils/xlsx',
      'src/components/InfiniteTable/export',
      '--selectProjects',
      'react',
    ],
    { cwd: source, stdio: 'inherit', env },
  );
  Object.keys(SAMPLES).forEach((name) => copySample(out, name));
  console.log(`[samples] ${Object.keys(SAMPLES).length} from the jest specs`);

  const pages = spawnSync(
    'node',
    [
      '../scripts/with-ports.mjs',
      'npx',
      'playwright',
      'test',
      'src/pages/tests/export',
      '--project=react',
      '--reporter=line',
    ],
    { cwd: examples, stdio: 'inherit', env },
  );
  if (pages.status === 0) {
    Object.keys(PAGE_SAMPLES).forEach((name) => copySample(out, name));
    console.log(
      `[samples] ${Object.keys(PAGE_SAMPLES).length} from the Playwright specs`,
    );
  } else {
    console.log(
      '[samples] the page samples were left as they are: the Playwright specs did not pass (is the examples app running?)',
    );
  }

  spawnSync('node', ['scripts/render-export-samples.mjs', here], {
    cwd: examples,
    stdio: 'inherit',
  });
} finally {
  rmSync(out, { recursive: true, force: true });
}

// Rewrites the sample files in this folder from the export's jest specs:
//   node test/xlsx-check/samples/update.mjs      (from source/)
// Each sample is a fixture the specs save: <name>/<name>.xlsx and the
// <name>/expected.json the file checks compare it with. The .xlsx files
// differ on every run in their creation date only.
import { execFileSync } from 'node:child_process';
import { cpSync, mkdtempSync, readdirSync, rmSync, statSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const source = join(here, '..', '..', '..');

// what each sample shows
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

const out = mkdtempSync(join(tmpdir(), 'export-samples-'));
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
    {
      cwd: source,
      stdio: 'inherit',
      env: { ...process.env, EXPORT_FIXTURES_DIR: out },
    },
  );
  for (const entry of readdirSync(here)) {
    if (statSync(join(here, entry)).isDirectory()) {
      rmSync(join(here, entry), { recursive: true });
    }
  }
  for (const name of Object.keys(SAMPLES)) {
    cpSync(join(out, name), join(here, name), { recursive: true });
  }
  console.log(`wrote ${Object.keys(SAMPLES).length} samples to ${here}`);
} finally {
  rmSync(out, { recursive: true, force: true });
}

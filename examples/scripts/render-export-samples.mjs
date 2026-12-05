#!/usr/bin/env node
// Pictures of the export samples as LibreOffice opens them: a
// libreoffice.png beside every <name>/<name>.xlsx of the samples folder
// (source/test/xlsx-check/samples). Run by that folder's update.mjs, or:
//
//   node scripts/render-export-samples.mjs [samples folder]
//
// LibreOffice converts each workbook to HTML, all sheets, and a headless
// browser takes the picture (LibreOffice's own PNG export only draws the
// first printed page). The file's hidden rows are left out, as in the app.
// A long workbook is cut at MAX_HEIGHT: a picture of a 10k-row sheet is
// too big for the browser, and too long to read.
// Needs soffice (SOFFICE, the PATH, or /Applications on macOS); without it
// nothing is written.
import { execFileSync } from 'node:child_process';
import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readdirSync,
  rmSync,
  statSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { basename, join, resolve } from 'node:path';
import { pathToFileURL } from 'node:url';

import { chromium } from '@playwright/test';

const samples = resolve(process.argv[2] || '../source/test/xlsx-check/samples');

// light grid lines and a spreadsheet font over LibreOffice's HTML
const SHEET_CSS = `
  body { margin: 16px; background: #fff; }
  body, div, table, thead, tbody, tfoot, tr, th, td, p {
    font-family: Calibri, Carlito, Arial, sans-serif !important;
    font-size: 13px !important;
  }
  table { border-collapse: collapse; }
  td { border: 1px solid #e3e3e3; padding: 1px 5px; white-space: nowrap; }
  h1 { font-size: 15px !important; margin: 14px 0 6px; }
`;

function findSoffice() {
  if (process.env.SOFFICE) return process.env.SOFFICE;
  for (const name of ['soffice', 'libreoffice']) {
    try {
      return execFileSync('which', [name], { encoding: 'utf8' }).trim();
    } catch {}
  }
  const mac = '/Applications/LibreOffice.app/Contents/MacOS/soffice';
  return existsSync(mac) ? mac : null;
}

const soffice = findSoffice();
if (!soffice) {
  console.log(
    '[samples] libreoffice.png skipped: soffice was not found (set SOFFICE to its path)',
  );
  process.exit(0);
}

// in CSS pixels
const MAX_HEIGHT = 4000;

const files = readdirSync(samples)
  .filter((name) => statSync(join(samples, name)).isDirectory())
  .map((name) => join(samples, name, `${name}.xlsx`))
  .filter((file) => existsSync(file));
const work = mkdtempSync(join(tmpdir(), 'export-samples-lo-'));
const htmlDir = join(work, 'html');
mkdirSync(htmlDir);
const browser = await chromium.launch();
let written = 0;
try {
  execFileSync(
    soffice,
    [
      `-env:UserInstallation=${pathToFileURL(join(work, 'profile'))}`,
      '--headless',
      '--norestore',
      '--convert-to',
      'html',
      '--outdir',
      htmlDir,
      ...files,
    ],
    // LibreOffice's own lines only matter when it fails: the error has them
    { stdio: 'pipe', encoding: 'utf8', timeout: 10 * 60 * 1000 },
  );
  const page = await browser.newPage({
    viewport: { width: 1400, height: 600 },
    deviceScaleFactor: 1.5,
  });
  for (const file of files) {
    const name = basename(file, '.xlsx');
    const html = join(htmlDir, `${name}.html`);
    if (!existsSync(html)) {
      console.log(`[samples] ${name}: LibreOffice wrote no HTML`);
      continue;
    }
    await page.goto(pathToFileURL(html).href);
    await page.addStyleTag({ content: SHEET_CSS });
    const { width, height } = await page.evaluate(() => ({
      width: document.documentElement.scrollWidth,
      height: document.documentElement.scrollHeight,
    }));
    await page.screenshot({
      path: join(samples, name, 'libreoffice.png'),
      fullPage: true,
      ...(height > MAX_HEIGHT
        ? { clip: { x: 0, y: 0, width, height: MAX_HEIGHT } }
        : null),
    });
    written++;
  }
  console.log(
    `[samples] libreoffice.png for ${written} of ${files.length} files`,
  );
} catch (error) {
  console.error(
    `[samples] LibreOffice failed: ${error.message}\n${error.stdout ?? ''}${
      error.stderr ?? ''
    }`,
  );
  process.exitCode = 1;
} finally {
  await browser.close();
  rmSync(work, { recursive: true, force: true });
}

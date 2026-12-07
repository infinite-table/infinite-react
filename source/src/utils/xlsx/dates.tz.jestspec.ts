// Dates through the writer under other time zones. The zone of a running
// Node process can't be changed from a spec, so the writer runs in child
// processes started with TZ set.

import { spawnSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

type ProbeResult = {
  zone: string;
  offsets: number[];
  result: {
    label: string;
    serial: number;
    written: number;
    numFmtId: number;
    hasTime: boolean;
    parts: number[];
  }[];
};

let dir = '';
let bundle = '';

beforeAll(() => {
  // esbuild is a dev dependency of the build
  // eslint-disable-next-line @typescript-eslint/no-var-requires
  const esbuild = require('esbuild');
  dir = mkdtempSync(join(tmpdir(), 'xlsx-tz-'));
  bundle = join(dir, 'tzProbe.js');
  esbuild.buildSync({
    entryPoints: [join(__dirname, 'testing', 'tzProbe.ts')],
    bundle: true,
    platform: 'node',
    format: 'cjs',
    outfile: bundle,
    logLevel: 'silent',
  });
});

afterAll(() => {
  if (dir) {
    rmSync(dir, { recursive: true, force: true });
  }
});

function run(zone: string): ProbeResult {
  const child = spawnSync(process.execPath, [bundle], {
    env: { ...process.env, TZ: zone },
    encoding: 'utf8',
  });
  if (child.status !== 0) {
    throw new Error('probe failed: ' + child.stderr);
  }
  return JSON.parse(child.stdout);
}

/**
 * The serial of wall-clock parts, computed independently of the writer.
 */
function serialOf(parts: number[]) {
  const [y, m, d, h = 0, mi = 0, s = 0] = parts;
  const days =
    (Date.UTC(y, m, d, h, mi, s) - Date.UTC(1899, 11, 30)) / 86400000;
  return days < 61 ? days - 1 : days;
}

describe.each([
  ['America/New_York', [300, 240]],
  ['Asia/Tokyo', [-540, -540]],
])('dates in %s', (zone, offsets) => {
  let probe: ProbeResult;
  const find = (label: string) =>
    probe.result.find((item) => item.label === label)!;

  beforeAll(() => {
    probe = run(zone);
  });

  test('the zone is in effect', () => {
    expect(probe.zone).toBe(zone);
    expect(probe.offsets).toEqual(offsets);
  });

  test('the written serial is the serial of the local wall-clock parts', () => {
    for (const item of probe.result) {
      expect({ label: item.label, written: item.written }).toEqual({
        label: item.label,
        written: serialOf(item.parts),
      });
      expect(item.written).toBe(item.serial);
    }
  });

  test("1900 around Excel's fake leap day", () => {
    expect(find('1900-01-01').written).toBe(1);
    expect(find('1900-02-28').written).toBe(59);
    expect(find('1900-03-01').written).toBe(61);
  });

  test('a DST change day is a whole day', () => {
    expect(find('after spring').written - find('spring day').written).toBe(1);
    expect(find('after autumn').written - find('autumn day').written).toBe(1);
    expect(find('spring noon').written).toBe(find('spring day').written + 0.5);
    expect(find('autumn noon').written).toBe(find('autumn day').written + 0.5);
  });

  test('an instant with an offset is written at its local time', () => {
    const utc = find('utc 10:30');
    const local =
      zone === 'Asia/Tokyo'
        ? [2026, 0, 15, 19, 30, 0]
        : [2026, 0, 15, 5, 30, 0];
    expect(utc.parts).toEqual(local);
    expect(utc.written).toBe(serialOf(local));
  });

  test('the column has times, so every Date in it is date + time', () => {
    for (const item of probe.result) {
      expect(item.numFmtId).toBe(22);
    }
  });

  if (zone === 'America/New_York') {
    test('a time that does not exist moves forward, as the Date does', () => {
      expect(find('spring 02:30').parts).toEqual([2026, 2, 8, 3, 30, 0]);
    });
  }
});

// Run in a child process with TZ set (see dates.tz.jestspec.ts): writes
// Dates through the real writer, reads the file back and prints what it
// found as JSON.

import { writeXlsx } from '../index';
import { dateHasTime, toExcelSerial } from '../dates';
import { checkInvariants, readXlsx } from './readXlsx';
import { saveFixture } from './saveFixture';

type Probe = { label: string; date: Date };

async function main() {
  const probes: Probe[] = [
    { label: '1900-01-01', date: new Date(1900, 0, 1) },
    { label: '1900-02-28', date: new Date(1900, 1, 28) },
    { label: '1900-03-01', date: new Date(1900, 2, 1) },
    { label: 'spring day', date: new Date(2026, 2, 8) },
    { label: 'spring noon', date: new Date(2026, 2, 8, 12) },
    { label: 'spring 02:30', date: new Date(2026, 2, 8, 2, 30) },
    { label: 'after spring', date: new Date(2026, 2, 9) },
    { label: 'autumn day', date: new Date(2026, 10, 1) },
    { label: 'autumn noon', date: new Date(2026, 10, 1, 12) },
    { label: 'after autumn', date: new Date(2026, 10, 2) },
    { label: 'utc 10:30', date: new Date('2026-01-15T10:30:00Z') },
    { label: 'offset +05:00', date: new Date('2026-01-15T10:30:00+05:00') },
    { label: 'local 23:59:59', date: new Date(2026, 5, 30, 23, 59, 59) },
  ];
  const blob = await writeXlsx(
    [
      {
        name: 'Dates',
        columns: [{ id: 'label' }, { id: 'date' }],
        headerRows: [],
        rows: probes.map((probe) => ({
          cells: [{ value: probe.label }, { value: probe.date }],
        })),
      },
    ],
    { warnings: { add: () => {} } },
  );
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const book = readXlsx(bytes);
  const problems = checkInvariants(book);
  if (problems.length) {
    throw new Error(problems.join('; '));
  }
  const zone = Intl.DateTimeFormat().resolvedOptions().timeZone;
  saveFixture('dates-tz-' + zone, bytes, book);
  const sheet = book.sheets[0];
  const result = probes.map((probe, i) => ({
    label: probe.label,
    serial: toExcelSerial(probe.date),
    written: Number(sheet.cells['B' + (i + 1)].v),
    numFmtId: sheet.cells['B' + (i + 1)].style.numFmtId,
    hasTime: dateHasTime(probe.date),
    parts: [
      probe.date.getFullYear(),
      probe.date.getMonth(),
      probe.date.getDate(),
      probe.date.getHours(),
      probe.date.getMinutes(),
      probe.date.getSeconds(),
    ],
  }));
  process.stdout.write(
    JSON.stringify({
      zone,
      offsets: [
        new Date(2026, 0, 15).getTimezoneOffset(),
        new Date(2026, 6, 15).getTimezoneOffset(),
      ],
      result,
    }),
  );
}

main().catch((error) => {
  process.stderr.write(String(error && error.stack));
  process.exit(1);
});

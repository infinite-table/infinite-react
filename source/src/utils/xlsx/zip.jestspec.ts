import * as zlib from 'node:zlib';

import { crc32, crc32Combine } from './crc32';
import { readXlsx } from './testing/readXlsx';
import { encodeUtf8, ZipWriter } from './zip';

function zlibCrc(bytes: Uint8Array): number {
  return (
    (zlib as unknown as { crc32: (data: Uint8Array) => number }).crc32(
      bytes,
    ) >>> 0
  );
}

function randomBytes(length: number, seed: number) {
  const bytes = new Uint8Array(length);
  let a = seed;
  for (let i = 0; i < length; i++) {
    a = (a * 1103515245 + 12345) >>> 0;
    bytes[i] = a >>> 24;
  }
  return bytes;
}

async function unzip(blob: Blob) {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  // readXlsx needs a workbook; read the raw zip through it only for the
  // entries, so use a minimal reader here
  const view = new DataView(bytes.buffer);
  let eocd = bytes.length - 22;
  while (view.getUint32(eocd, true) !== 0x06054b50) {
    eocd--;
  }
  const count = view.getUint16(eocd + 10, true);
  let offset = view.getUint32(eocd + 16, true);
  const entries: {
    name: string;
    method: number;
    flags: number;
    text: string;
  }[] = [];
  for (let i = 0; i < count; i++) {
    const method = view.getUint16(offset + 10, true);
    const crc = view.getUint32(offset + 16, true);
    const compressedSize = view.getUint32(offset + 20, true);
    const nameLength = view.getUint16(offset + 28, true);
    const local = view.getUint32(offset + 42, true);
    const name = new TextDecoder().decode(
      bytes.subarray(offset + 46, offset + 46 + nameLength),
    );
    const flags = view.getUint16(local + 6, true);
    const start =
      local +
      30 +
      view.getUint16(local + 26, true) +
      view.getUint16(local + 28, true);
    const raw = bytes.subarray(start, start + compressedSize);
    const data = method === 8 ? new Uint8Array(zlib.inflateRawSync(raw)) : raw;
    expect(zlibCrc(data)).toBe(crc);
    entries.push({ name, method, flags, text: new TextDecoder().decode(data) });
    offset += 46 + nameLength;
  }
  return entries;
}

describe('crc32', () => {
  test('matches zlib', () => {
    for (const length of [0, 1, 7, 8, 9, 1000, 65537]) {
      const bytes = randomBytes(length, length + 1);
      expect(crc32(bytes)).toBe(zlibCrc(bytes));
    }
    expect(crc32(encodeUtf8('123456789'))).toBe(0xcbf43926);
  });

  test('continues across chunks', () => {
    const bytes = randomBytes(5000, 3);
    expect(crc32(bytes.subarray(1234), crc32(bytes.subarray(0, 1234)))).toBe(
      zlibCrc(bytes),
    );
  });

  test('combines', () => {
    const a = randomBytes(777, 5);
    const b = randomBytes(100003, 6);
    const both = new Uint8Array(a.length + b.length);
    both.set(a);
    both.set(b, a.length);
    expect(crc32Combine(crc32(a), crc32(b), b.length)).toBe(zlibCrc(both));
    expect(crc32Combine(crc32(a), 0, 0)).toBe(crc32(a));
  });
});

describe('zip writer', () => {
  test.each(['store', 'deflate'] as const)(
    '%s entries, head before streamed text',
    async (compression) => {
      const zip = new ZipWriter({ compression });
      const entry = zip.openEntry('b.txt');
      let expected = '';
      for (let i = 0; i < 20000; i++) {
        const line = 'line ' + i + ' ünï\n';
        expected += line;
        const flushed = entry.write(line);
        if (flushed) {
          await flushed;
        }
      }
      // a head longer than one stored block
      const head = 'HEAD'.repeat(40000);
      await entry.close(head);
      await zip.addEntry('a.txt', 'first');
      const blob = zip.finish('application/zip', ['a.txt']);
      const entries = await unzip(blob);
      expect(entries.map((e) => e.name)).toEqual(['a.txt', 'b.txt']);
      expect(entries[0].text).toBe('first');
      expect(entries[1].text).toBe(head + expected);
      for (const item of entries) {
        expect(item.method).toBe(compression === 'store' ? 0 : 8);
        // no data descriptor
        expect(item.flags & 8).toBe(0);
      }
      if (compression === 'deflate') {
        // the head is stored as it is; the streamed text is compressed
        expect(blob.size).toBeLessThan(head.length + expected.length / 2);
      }
    },
  );

  test('auto uses deflate when CompressionStream exists', () => {
    expect(new ZipWriter({}).compressed).toBe(
      typeof CompressionStream !== 'undefined',
    );
    expect(new ZipWriter({ compression: 'store' }).compressed).toBe(false);
  });

  test('EXPORT004 for a part over the limit', async () => {
    const zip = new ZipWriter({ compression: 'store', partByteLimit: 1000 });
    const entry = zip.openEntry('big.txt');
    entry.write('x'.repeat(999));
    await expect(entry.close('yy')).rejects.toMatchObject({
      name: 'InfiniteTableExportError',
      code: 'EXPORT004',
    });
  });

  test('EXPORT004 for a file over the limit', async () => {
    const zip = new ZipWriter({ compression: 'store', fileByteLimit: 5000 });
    await zip.addEntry('a.txt', 'x'.repeat(3000));
    await expect(zip.addEntry('b.txt', 'x'.repeat(3000))).rejects.toMatchObject(
      {
        code: 'EXPORT004',
      },
    );
  });

  test('a workbook-shaped zip reads back', async () => {
    // readXlsx needs the package parts; this only proves the reader accepts
    // the zip layout (checked fully in writeXlsx.jestspec.ts)
    const zip = new ZipWriter({ compression: 'deflate' });
    await zip.addEntry('_rels/.rels', '<Relationships xmlns="x"/>');
    const blob = zip.finish('application/zip');
    const bytes = new Uint8Array(await blob.arrayBuffer());
    expect(() => readXlsx(bytes)).toThrow('No officeDocument relationship');
  });
});

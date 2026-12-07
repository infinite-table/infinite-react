// A zip writer for the xlsx container. No data descriptors and no Zip64:
// each entry's output chunks are collected, then its local header is built
// with the final CRC and sizes and put in front of them. The result is a Blob
// made of parts, so nothing is concatenated in memory.

import { crc32, crc32Combine } from './crc32';
import { createExportError } from './errors';

export type ZipCompression = 'auto' | 'deflate' | 'store';

export type ZipOptions = {
  compression?: ZipCompression;
  /**
   * The largest uncompressed (and compressed) size of one entry. Default and
   * maximum: 4 GiB - 1, the 32-bit field of a zip without Zip64.
   */
  partByteLimit?: number;
  /**
   * The largest size of the whole file. Default and maximum: 4 GiB - 1.
   */
  fileByteLimit?: number;
};

const MAX_32 = 0xffffffff;
// Text is collected into chunks of about this many UTF-16 units before it is
// encoded and handed to the compressor.
const CHUNK_CHARS = 65536;
// Stored deflate blocks hold at most 65,535 bytes.
const STORED_BLOCK = 65535;
// 1980-01-01 00:00, the earliest DOS date: entries carry no real time, so the
// same input always gives the same bytes.
const DOS_DATE = 0x21;

let ENCODER: TextEncoder | undefined;

export function encodeUtf8(text: string): Uint8Array {
  if (!ENCODER) {
    ENCODER = new TextEncoder();
  }
  return ENCODER.encode(text);
}

function canDeflate(): boolean {
  if (typeof CompressionStream === 'undefined') {
    return false;
  }
  try {
    new CompressionStream('deflate-raw' as CompressionFormat);
    return true;
  } catch {
    return false;
  }
}

type FinishedEntry = {
  nameText: string;
  name: Uint8Array;
  method: number;
  crc: number;
  compressedSize: number;
  size: number;
  data: Blob;
};

function writeUint16(view: DataView, offset: number, value: number) {
  view.setUint16(offset, value, true);
}
function writeUint32(view: DataView, offset: number, value: number) {
  view.setUint32(offset, value >>> 0, true);
}

function localHeader(entry: FinishedEntry): Uint8Array {
  const bytes = new Uint8Array(30 + entry.name.length);
  const view = new DataView(bytes.buffer);
  writeUint32(view, 0, 0x04034b50);
  writeUint16(view, 4, 20); // version needed: 2.0
  writeUint16(view, 6, 0x0800); // flags: UTF-8 names, no data descriptor
  writeUint16(view, 8, entry.method);
  writeUint16(view, 10, 0); // time
  writeUint16(view, 12, DOS_DATE);
  writeUint32(view, 14, entry.crc);
  writeUint32(view, 18, entry.compressedSize);
  writeUint32(view, 22, entry.size);
  writeUint16(view, 26, entry.name.length);
  writeUint16(view, 28, 0); // extra field length
  bytes.set(entry.name, 30);
  return bytes;
}

function centralHeader(entry: FinishedEntry, offset: number): Uint8Array {
  const bytes = new Uint8Array(46 + entry.name.length);
  const view = new DataView(bytes.buffer);
  writeUint32(view, 0, 0x02014b50);
  writeUint16(view, 4, 20); // version made by
  writeUint16(view, 6, 20); // version needed
  writeUint16(view, 8, 0x0800);
  writeUint16(view, 10, entry.method);
  writeUint16(view, 12, 0);
  writeUint16(view, 14, DOS_DATE);
  writeUint32(view, 16, entry.crc);
  writeUint32(view, 20, entry.compressedSize);
  writeUint32(view, 24, entry.size);
  writeUint16(view, 28, entry.name.length);
  // extra, comment, disk number, internal and external attributes: 0
  writeUint32(view, 42, offset);
  bytes.set(entry.name, 46);
  return bytes;
}

/**
 * Raw bytes as stored (uncompressed) deflate blocks, none of them final.
 * Stored blocks start and end on a byte boundary, so a compressor's output
 * can follow them and the whole is one valid deflate stream.
 */
function storedBlocks(bytes: Uint8Array): Uint8Array[] {
  const parts: Uint8Array[] = [];
  for (let offset = 0; offset < bytes.length; offset += STORED_BLOCK) {
    const length = Math.min(STORED_BLOCK, bytes.length - offset);
    const header = new Uint8Array(5);
    header[0] = 0; // BFINAL = 0, BTYPE = 00 (stored)
    header[1] = length & 0xff;
    header[2] = length >>> 8;
    header[3] = ~length & 0xff;
    header[4] = (~length >>> 8) & 0xff;
    parts.push(header, bytes.subarray(offset, offset + length));
  }
  return parts;
}

export class ZipEntryWriter {
  private zip: ZipWriter;
  private name: string;
  private deflate: boolean;
  private pending: string[] = [];
  private pendingLength = 0;
  private crc = 0;
  private size = 0;
  private compressedSize = 0;
  private chunks: Uint8Array[] = [];
  private writer: WritableStreamDefaultWriter<BufferSource> | undefined;
  private reading: Promise<void> | undefined;
  private flushing: Promise<void> | undefined;
  private failed = false;

  constructor(zip: ZipWriter, name: string, deflate: boolean) {
    this.zip = zip;
    this.name = name;
    this.deflate = deflate;
    if (deflate) {
      const stream = new CompressionStream('deflate-raw' as CompressionFormat);
      this.writer = stream.writable.getWriter();
      // The readable side is read from the start, so the compressor never
      // waits on a full queue.
      this.reading = this.read(stream.readable.getReader());
      this.reading.catch(() => {});
    }
  }

  private async read(reader: ReadableStreamDefaultReader<Uint8Array>) {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) {
        return;
      }
      this.chunks.push(value);
      this.compressedSize += value.length;
    }
  }

  /**
   * Adds text. Returns a promise only when a chunk was handed to the
   * compressor; awaiting it keeps memory bounded.
   */
  write(text: string): Promise<void> | undefined {
    this.pending.push(text);
    this.pendingLength += text.length;
    if (this.pendingLength >= CHUNK_CHARS) {
      return this.flush();
    }
    return undefined;
  }

  private flush(): Promise<void> | undefined {
    if (!this.pendingLength) {
      this.pending.length = 0;
      return undefined;
    }
    const bytes = encodeUtf8(
      this.pending.length === 1 ? this.pending[0] : this.pending.join(''),
    );
    this.pending = [];
    this.pendingLength = 0;
    this.crc = crc32(bytes, this.crc);
    this.size += bytes.length;
    this.zip.checkPartSize(this.name, this.size);
    if (this.writer) {
      const previous = this.flushing;
      const written = this.writer.write(bytes as BufferSource).then(() => {
        this.zip.checkPartSize(this.name, this.compressedSize);
        this.zip.checkFileSize(this.compressedSize);
      });
      // close() waits for every chunk, also when a caller didn't
      this.flushing = previous
        ? Promise.all([previous, written]).then(() => {})
        : written;
      this.flushing.catch(() => {});
      return written;
    }
    this.chunks.push(bytes);
    this.compressedSize += bytes.length;
    this.zip.checkFileSize(this.compressedSize);
    return undefined;
  }

  /**
   * Ends the entry. `head` is text that belongs before everything written so
   * far: the writer learns some of a worksheet's leading elements (its
   * dimension, its outline depth) only after the rows.
   */
  async close(head?: string): Promise<void> {
    await this.flush();
    if (this.flushing) {
      await this.flushing;
    }
    if (this.writer) {
      await this.writer.close();
      await this.reading;
    }
    let crc = this.crc;
    let size = this.size;
    let compressedSize = this.compressedSize;
    let parts: Uint8Array[] = this.chunks;
    if (head) {
      const headBytes = encodeUtf8(head);
      crc = crc32Combine(crc32(headBytes), crc, size);
      size += headBytes.length;
      const headParts = this.deflate ? storedBlocks(headBytes) : [headBytes];
      for (let i = 0; i < headParts.length; i++) {
        compressedSize += headParts[i].length;
      }
      parts = headParts.concat(parts);
    }
    this.zip.checkPartSize(this.name, size);
    this.zip.checkPartSize(this.name, compressedSize);
    this.chunks = [];
    this.zip.finishEntry({
      nameText: this.name,
      name: encodeUtf8(this.name),
      method: this.deflate ? 8 : 0,
      crc,
      size,
      compressedSize,
      data: new Blob(parts as BlobPart[]),
    });
  }

  abort(reason: unknown) {
    if (this.failed) {
      return;
    }
    this.failed = true;
    this.chunks = [];
    if (this.writer) {
      this.writer.abort(reason).catch(() => {});
    }
  }
}

export class ZipWriter {
  private deflate: boolean;
  private partByteLimit: number;
  private fileByteLimit: number;
  private entries: { name: string; entry: FinishedEntry }[] = [];
  private bytesSoFar = 0;
  private open: ZipEntryWriter | undefined;

  constructor(options: ZipOptions = {}) {
    const compression = options.compression || 'auto';
    this.deflate =
      compression === 'store'
        ? false
        : compression === 'deflate'
        ? true
        : canDeflate();
    this.partByteLimit = Math.min(options.partByteLimit ?? MAX_32, MAX_32);
    this.fileByteLimit = Math.min(options.fileByteLimit ?? MAX_32, MAX_32);
  }

  get compressed() {
    return this.deflate;
  }

  checkPartSize(name: string, size: number) {
    if (size > this.partByteLimit) {
      throw createExportError(
        'EXPORT004',
        'The file part "' +
          name +
          '" is larger than ' +
          this.partByteLimit +
          ' bytes, the most a zip without Zip64 can hold.',
      );
    }
  }

  checkFileSize(pendingBytes: number) {
    this.checkTotalSize(this.bytesSoFar + pendingBytes);
  }

  private checkTotalSize(total: number) {
    if (total > this.fileByteLimit) {
      throw createExportError(
        'EXPORT004',
        'The file is larger than ' +
          this.fileByteLimit +
          ' bytes, the most a zip without Zip64 can hold.',
      );
    }
  }

  openEntry(name: string): ZipEntryWriter {
    this.open = new ZipEntryWriter(this, name, this.deflate);
    return this.open;
  }

  /**
   * Writes a whole entry from text that is already known.
   */
  async addEntry(name: string, text: string): Promise<void> {
    const entry = this.openEntry(name);
    entry.write(text);
    await entry.close();
  }

  finishEntry(entry: FinishedEntry) {
    this.open = undefined;
    this.bytesSoFar += 30 + entry.name.length + entry.compressedSize;
    this.checkFileSize(0);
    this.entries.push({ name: entry.nameText, entry });
  }

  abort(reason: unknown) {
    if (this.open) {
      this.open.abort(reason);
      this.open = undefined;
    }
    this.entries = [];
  }

  /**
   * The zip file. Entries named in `order` come first, in that order; the
   * others follow in the order they were written.
   */
  finish(type: string, order: string[] = []): Blob {
    const rank = (name: string) => {
      const index = order.indexOf(name);
      return index === -1 ? order.length : index;
    };
    const sorted = this.entries
      .map((item, index) => ({ item, index }))
      .sort(
        (a, b) => rank(a.item.name) - rank(b.item.name) || a.index - b.index,
      )
      .map(({ item }) => item.entry);

    const parts: BlobPart[] = [];
    const central: Uint8Array[] = [];
    let offset = 0;
    let centralSize = 0;
    for (const entry of sorted) {
      const header = localHeader(entry);
      parts.push(header as BlobPart, entry.data);
      const record = centralHeader(entry, offset);
      central.push(record);
      centralSize += record.length;
      offset += header.length + entry.compressedSize;
    }
    this.checkTotalSize(offset + centralSize + 22);
    const end = new Uint8Array(22);
    const view = new DataView(end.buffer);
    writeUint32(view, 0, 0x06054b50);
    writeUint16(view, 8, sorted.length);
    writeUint16(view, 10, sorted.length);
    writeUint32(view, 12, centralSize);
    writeUint32(view, 16, offset);
    for (const record of central) {
      parts.push(record as BlobPart);
    }
    parts.push(end as BlobPart);
    this.entries = [];
    return new Blob(parts, { type });
  }
}

// CRC-32 (the zip / PNG polynomial), slice-by-8. The tables are built on
// first use, so importing this file costs nothing.

let TABLES: Int32Array | undefined;

function getTables(): Int32Array {
  if (TABLES) {
    return TABLES;
  }
  const tables = new Int32Array(256 * 8);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) {
      c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    }
    tables[n] = c;
  }
  for (let n = 0; n < 256; n++) {
    let c = tables[n];
    for (let k = 1; k < 8; k++) {
      c = tables[c & 0xff] ^ (c >>> 8);
      tables[k * 256 + n] = c;
    }
  }
  TABLES = tables;
  return tables;
}

/**
 * Continues a CRC-32 over `bytes`. Start with `crc = 0`.
 */
export function crc32(bytes: Uint8Array, crc = 0): number {
  const t = getTables();
  let c = ~crc;
  let i = 0;
  const length = bytes.length;
  const end8 = length - (length % 8);
  while (i < end8) {
    const a =
      c ^
      (bytes[i] |
        (bytes[i + 1] << 8) |
        (bytes[i + 2] << 16) |
        (bytes[i + 3] << 24));
    const b =
      bytes[i + 4] |
      (bytes[i + 5] << 8) |
      (bytes[i + 6] << 16) |
      (bytes[i + 7] << 24);
    c =
      t[1792 + (a & 0xff)] ^
      t[1536 + ((a >>> 8) & 0xff)] ^
      t[1280 + ((a >>> 16) & 0xff)] ^
      t[1024 + (a >>> 24)] ^
      t[768 + (b & 0xff)] ^
      t[512 + ((b >>> 8) & 0xff)] ^
      t[256 + ((b >>> 16) & 0xff)] ^
      t[b >>> 24];
    i += 8;
  }
  while (i < length) {
    c = t[(c ^ bytes[i++]) & 0xff] ^ (c >>> 8);
  }
  return ~c >>> 0;
}

function gf2Times(matrix: Uint32Array, vector: number): number {
  let sum = 0;
  let i = 0;
  while (vector) {
    if (vector & 1) {
      sum ^= matrix[i];
    }
    vector >>>= 1;
    i++;
  }
  return sum >>> 0;
}

function gf2Square(square: Uint32Array, matrix: Uint32Array) {
  for (let n = 0; n < 32; n++) {
    square[n] = gf2Times(matrix, matrix[n]);
  }
}

/**
 * The CRC-32 of `A + B` from `crc32(A)`, `crc32(B)` and the length of B
 * (zlib's crc32_combine). Lets the writer put bytes it only knows at the end
 * in front of bytes it has already streamed.
 */
export function crc32Combine(
  crcA: number,
  crcB: number,
  lengthB: number,
): number {
  if (lengthB <= 0) {
    return crcA >>> 0;
  }
  const even = new Uint32Array(32);
  const odd = new Uint32Array(32);
  odd[0] = 0xedb88320;
  let row = 1;
  for (let n = 1; n < 32; n++) {
    odd[n] = row;
    row <<= 1;
  }
  gf2Square(even, odd);
  gf2Square(odd, even);
  let crc = crcA >>> 0;
  let length = lengthB;
  do {
    gf2Square(even, odd);
    if (length % 2) {
      crc = gf2Times(even, crc);
    }
    length = Math.floor(length / 2);
    if (length === 0) {
      break;
    }
    gf2Square(odd, even);
    if (length % 2) {
      crc = gf2Times(odd, crc);
    }
    length = Math.floor(length / 2);
  } while (length !== 0);
  return (crc ^ crcB) >>> 0;
}

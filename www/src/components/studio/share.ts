/*
 * The share link: `/studio?s=v1.<payload>`, where the payload is the spec as
 * JSON, deflated and base64url-encoded. `v1` is the payload format; a newer
 * format gets a new prefix, and `decodeSpec` keeps reading the old ones.
 *
 * Pasted rows can make the link too long for a URL; `encodeSpec` then leaves
 * them out (the data keeps its columns, marked `omitted`).
 */

import { type GridSpec, validateSpec } from './spec';

const PREFIX = 'v1.';

/** links longer than this leave the pasted rows out */
export const MAX_SHARE_PAYLOAD = 12_000;

function toBase64Url(bytes: Uint8Array) {
  let binary = '';
  for (let i = 0; i < bytes.length; i += 0x8000) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  }
  return btoa(binary)
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}

function fromBase64Url(text: string) {
  const base64 = text.replace(/-/g, '+').replace(/_/g, '/');
  const binary = atob(base64 + '='.repeat((4 - (base64.length % 4)) % 4));
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

async function pipe(
  bytes: Uint8Array,
  stream: CompressionStream | DecompressionStream,
) {
  const output = new Blob([bytes as BlobPart]).stream().pipeThrough(stream);
  return new Uint8Array(await new Response(output).arrayBuffer());
}

async function compress(text: string) {
  const bytes = new TextEncoder().encode(text);
  return toBase64Url(await pipe(bytes, new CompressionStream('deflate-raw')));
}

async function decompress(payload: string) {
  const bytes = await pipe(
    fromBase64Url(payload),
    new DecompressionStream('deflate-raw'),
  );
  return new TextDecoder().decode(bytes);
}

export type EncodedSpec = {
  /** the value of the `s` query parameter */
  value: string;
  /** the pasted rows didn't fit and were left out */
  rowsOmitted: boolean;
};

export async function encodeSpec(spec: GridSpec): Promise<EncodedSpec> {
  const value = PREFIX + (await compress(JSON.stringify(spec)));
  if (
    value.length <= MAX_SHARE_PAYLOAD ||
    spec.data.kind !== 'inline' ||
    !spec.data.rows.length
  ) {
    return { value, rowsOmitted: false };
  }
  const withoutRows: GridSpec = {
    ...spec,
    data: { ...spec.data, rows: [], omitted: true },
  };
  return {
    value: PREFIX + (await compress(JSON.stringify(withoutRows))),
    rowsOmitted: true,
  };
}

export async function decodeSpec(value: string): Promise<GridSpec> {
  if (!value.startsWith(PREFIX)) {
    throw new Error('This link was made by a newer version of Studio.');
  }
  const spec = JSON.parse(await decompress(value.slice(PREFIX.length)));
  const problems = validateSpec(spec);
  if (problems.length) {
    throw new Error(`The link holds an invalid grid: ${problems.join(', ')}.`);
  }
  return spec as GridSpec;
}

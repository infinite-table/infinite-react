/*
 * Makes a signed license key, and saves it to Airtable.
 *
 *   Product=infinite|Owner=Acme%20Corp|Type=universal|Seats=3|
 *   StartDate=2027-01-15|EndDate=2028-01-15|Created=2027-01-15|KeyFormat=2|
 *   S=<signature>
 *
 * The signature (Ed25519, base64url) covers everything before `|S=`. The grid
 * checks it with the public key:
 * source/src/components/InfiniteTable/hooks/useLicense/decode.ts
 *
 * Only Web Crypto, so this runs in Node as it is.
 */

export type LicenseRequest = {
  owner: string;
  count: number;
  ref?: string;
  /** yyyy-mm-dd; today by default */
  startDate?: string;
  /** yyyy-mm-dd; a year after the start by default */
  endDate?: string;
};

export type LicenseEnv = {
  AIRTABLE_API_KEY?: string;
  /** for the tests */
  AIRTABLE_ENDPOINT?: string;
  /** the Ed25519 private key: its 32 bytes, base64url */
  SIGNING_KEY_INFINITE?: string;
  /** the public key that the grid has (a var in wrangler.jsonc) */
  LICENSE_PUBLIC_KEY?: string;
};

const AIRTABLE_BASE = 'appp4TrjQnvby1iGP';
const AIRTABLE_TABLE = 'Infinite License Keys';

const TYPE = 'universal';

/** yyyy-mm-dd, of a day that exists */
const isDate = (date: unknown) =>
  typeof date === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  !isNaN(Date.parse(date)) &&
  new Date(date).toISOString().startsWith(date);

const today = () => new Date().toISOString().slice(0, 10);

/** The same day a year later; 28 February after a 29 February. */
export function aYearAfter(date: string) {
  const [year, month, day] = date.split('-');
  return `${Number(year) + 1}-${month}-${
    month === '02' && day === '29' ? '28' : day
  }`;
}

/**
 * Throws when the request can't make a license.
 */
export function checkLicenseRequest(request: LicenseRequest) {
  const { owner, count, startDate, endDate } = request;
  if (typeof owner !== 'string' || !owner.trim()) {
    throw new Error('no owner');
  }
  if (!Number.isInteger(Number(count)) || Number(count) < 1) {
    throw new Error(`not a number of developers: ${count}`);
  }
  for (const date of [startDate, endDate]) {
    if (date && !isDate(date)) {
      throw new Error(`not a date: ${date}`);
    }
  }
  if (endDate && endDate <= (startDate || today())) {
    throw new Error(`the license would end before it starts: ${endDate}`);
  }
}

// what comes before the 32 bytes of an Ed25519 private key in PKCS #8
const PKCS8_PREFIX = [
  0x30, 0x2e, 0x02, 0x01, 0x00, 0x30, 0x05, 0x06, 0x03, 0x2b, 0x65, 0x70, 0x04,
  0x22, 0x04, 0x20,
];

function fromBase64Url(text: string) {
  const binary = atob(text.trim().replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(binary, (char) => char.charCodeAt(0));
}

const toBase64Url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

/** The bytes of a key setting; the error never has its value. */
function keyFrom(
  env: LicenseEnv,
  name: 'SIGNING_KEY_INFINITE' | 'LICENSE_PUBLIC_KEY',
) {
  const value = env[name];
  if (!value) {
    throw new Error(`${name} is not set`);
  }
  let bytes: Uint8Array | undefined;
  try {
    bytes = fromBase64Url(value);
  } catch {
    // not base64url
  }
  if (bytes?.length !== 32) {
    throw new Error(`${name} is not a key of 32 bytes`);
  }
  return bytes;
}

/**
 * Signs the license. Throws when the grid wouldn't accept the key, because
 * the private key here is not the one of the grid's public key.
 */
async function sign(body: string, env: LicenseEnv) {
  const data = new TextEncoder().encode(body);
  const privateKey = await crypto.subtle.importKey(
    'pkcs8',
    Uint8Array.from([...PKCS8_PREFIX, ...keyFrom(env, 'SIGNING_KEY_INFINITE')]),
    'Ed25519',
    false,
    ['sign'],
  );
  const signature = await crypto.subtle.sign('Ed25519', privateKey, data);

  const publicKey = await crypto.subtle.importKey(
    'raw',
    keyFrom(env, 'LICENSE_PUBLIC_KEY'),
    'Ed25519',
    false,
    ['verify'],
  );
  if (!(await crypto.subtle.verify('Ed25519', publicKey, signature, data))) {
    throw new Error("SIGNING_KEY_INFINITE doesn't match LICENSE_PUBLIC_KEY");
  }
  return `${body}|S=${toBase64Url(new Uint8Array(signature))}`;
}

async function saveToAirtable(
  fields: Record<string, unknown>,
  env: LicenseEnv,
) {
  const endpoint = env.AIRTABLE_ENDPOINT || 'https://api.airtable.com';
  const response = await fetch(
    `${endpoint}/v0/${AIRTABLE_BASE}/${encodeURIComponent(AIRTABLE_TABLE)}`,
    {
      method: 'POST',
      headers: {
        authorization: `Bearer ${env.AIRTABLE_API_KEY}`,
        'content-type': 'application/json',
      },
      body: JSON.stringify({ records: [{ fields }] }),
    },
  );
  if (!response.ok) {
    const body = (await response.json().catch(() => ({}))) as {
      error?: { type?: string } | string;
    };
    const type = typeof body.error === 'string' ? body.error : body.error?.type;
    throw new Error(`Airtable refused the record: ${type || response.status}`);
  }
}

/** A new license key, saved to Airtable. */
export async function makeLicense(request: LicenseRequest, env: LicenseEnv) {
  checkLicenseRequest(request);
  if (!env.AIRTABLE_API_KEY) {
    throw new Error('AIRTABLE_API_KEY is not set');
  }
  const owner = request.owner.trim();
  const count = Number(request.count);
  const ref = request.ref ? String(request.ref).trim() : '';
  const startDate = request.startDate || today();
  const endDate = request.endDate || aYearAfter(startDate);

  const fields = [
    ['Product', 'infinite'],
    ['Owner', owner],
    ['Type', TYPE],
    ['Seats', String(count)],
    ['StartDate', startDate],
    ['EndDate', endDate],
    ['Created', today()],
    ...(ref ? [['Ref', ref]] : []),
    // the format of the key, not a version of the grid: the last signed field
    ['KeyFormat', '2'],
  ];
  const key = await sign(
    // encoded, so a value can have `=` and `|`
    fields
      .map(([name, value]) => `${name}=${encodeURIComponent(value)}`)
      .join('|'),
    env,
  );

  await saveToAirtable(
    {
      Owner: owner,
      'Start Date': startDate,
      'End Date': endDate,
      LicenseKey: key,
      'Dev count': count,
      Type: TYPE,
      Trial: false,
      Ref: ref,
    },
    env,
  );
  return key;
}

/** `EndDate` of a license key: yyyy-mm-dd. */
export function licenseEndDate(licenseKey: string) {
  const field = licenseKey.split('|').find((x) => x.startsWith('EndDate='));
  return field ? field.slice('EndDate='.length) : '';
}

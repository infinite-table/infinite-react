import { decodeBase64Url, utf8ToBytes, verifyEd25519 } from './ed25519';
import { LicenseDetails } from './LicenseDetails';

/** Infinite Table Ed25519 public key (32 bytes, base64url). */
export const INFINITE_PUBLIC_KEY =
  'srgnQaQjpBjBgn0TiblqntwigUbicyyF7tD9VLIsn30';

/** The format of the license keys that this version reads. */
const KEY_FORMAT = '2';

/** Is it a signed key of another format, which this version can't read? */
function hasOtherKeyFormat(licenseKey: string) {
  const match = /\|KeyFormat=(\d+)\|S=[^|]+$/.exec(licenseKey.trim());
  return !!match && match[1] !== KEY_FORMAT;
}

function isValidIsoDate(value: unknown): value is string {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    return false;
  }
  const parsed = Date.parse(`${value}T00:00:00.000Z`);
  if (Number.isNaN(parsed)) {
    return false;
  }
  return new Date(parsed).toISOString().startsWith(value);
}

function parseMajorVersion(version: string): number | null {
  const match = /^(\d+)/.exec((version ?? '').trim());
  return match ? Number(match[1]) : null;
}

export const FREE_USAGE_MESSAGE = `Thank you for using the Infinite Table free version! Every feature is free to use, in any product, as long as the "Powered by Infinite Table" footer stays visible and unaltered.

A license removes the footer: https://infinite-table.com/pricing
Licensing: https://infinite-table.com/docs/learn/licensing`;

let freeUsageNoteLogged = false;

export const logLicenseError = (
  lines: string[],
  fn: (...line: string[]) => void = console.error.bind(console),
) => {
  lines = ['* * * infinite-table.com * * *', ...lines];
  const max = Math.max(Math.max(...lines.map((l) => l.length)) + 4 * 2, 60); // 4 extra characters on each line, 3 stars and 1 space

  lines.forEach((line) => {
    let sideCount = (max - line.length) / 2 - 1; // there's 1 extra space on each side
    let offset = 0;

    if (sideCount !== Math.round(sideCount)) {
      offset = -1;
      sideCount = Math.round(sideCount);
    }
    const start = sideCount + offset;
    const end = sideCount;

    fn('*'.repeat(start) + ' ' + line + ' ' + '*'.repeat(end));
  });

  fn('*'.repeat(max));
};

export type LicenseCheckResult = {
  status: 'valid' | 'invalid' | 'expired';
  details?: LicenseDetails;
};

/**
 * Checks a license key, and returns its status and, when it is genuine, what it
 * says.
 */
export const checkLicenseDetailed = (
  licenseKey: string = '',
  packageInfo: { publishedAt: number; version: string },
  fn?: (...args: string[]) => void,
  options?: { publicKey?: string },
): LicenseCheckResult => {
  let details: LicenseDetails;

  try {
    details = decode(licenseKey, options?.publicKey);
  } catch (ex) {
    if (!licenseKey) {
      // no key at all is the free usage (the "Powered by" footer shows):
      // not an error, just a note in the console - once per page, however
      // many grids there are (and however many times they render)
      if (fn) {
        fn(FREE_USAGE_MESSAGE);
      } else if (!freeUsageNoteLogged) {
        freeUsageNoteLogged = true;
        console.info(FREE_USAGE_MESSAGE);
      }
      return { status: 'invalid' };
    }
    logLicenseError(
      hasOtherKeyFormat(licenseKey)
        ? [
            `Version "${packageInfo.version}" of Infinite Table can't read the format of your license key.`,
            'Please update Infinite Table, or visit infinite-table.com for a new key.',
          ]
        : [
            `You don't have a valid Infinite Table license`,
            'Please visit infinite-table.com to purchase a license.',
            'Thank you for playing fair!',
          ],
      fn,
    );
    return { status: 'invalid' };
  }

  if (details.major !== undefined) {
    const pkgMajor = parseMajorVersion(packageInfo.version);
    if (pkgMajor !== null && pkgMajor > details.major) {
      logLicenseError(
        [
          `Your Infinite Table license covers versions up to major ${details.major}.x.`,
          `You are using version "${packageInfo.version}" of Infinite Table.`,
          `Please visit infinite-table.com to renew your license.`,
          `Thank you for playing fair!`,
        ],
        fn,
      );
      return { status: 'expired', details };
    }
  }

  const currentVersionReleaseDate = new Date(packageInfo.publishedAt);
  const licenseEndDate = new Date(details.end);

  if (licenseEndDate < currentVersionReleaseDate) {
    logLicenseError(
      [
        `
Your Infinite Table license has expired on ${licenseEndDate.toDateString()}.
`,
        `You are using version "${
          packageInfo.version
        }" of Infinite Table, which was published on ${currentVersionReleaseDate.toDateString()}.`,
        `Please visit infinite-table.com to renew your license.`,
        `Thank you for playing fair!`,
      ],
      fn,
    );

    return { status: 'expired', details };
  }

  return { status: 'valid', details };
};

/**
 * - `valid` - the license key is valid
 * - `invalid` - the license key cannot be decoded (missing, wrong or tampered with)
 * - `expired` - the license key is genuine, but it expired before this version was published
 *
 * Logs to the console when the license is not valid: the free usage note
 * with `console.info` when there is no key, the details with `console.error`
 * otherwise.
 */
export const checkLicense = (
  licenseKey: string = '',
  packageInfo: { publishedAt: number; version: string },
  fn?: (...args: string[]) => void,
  options?: { publicKey?: string },
): 'valid' | 'invalid' | 'expired' =>
  checkLicenseDetailed(licenseKey, packageInfo, fn, options).status;

export const isValidLicense = (
  licenseKey: string = '',
  packageInfo: { publishedAt: number; version: string },
  fn?: (...args: string[]) => void,
  options?: { publicKey?: string },
) => checkLicense(licenseKey, packageInfo, fn, options) === 'valid';

/**
 * Verifies and decodes a signed license key (Ed25519). Throws when it isn't
 * genuine, which includes the keys of the format before 12.2.0.
 *   Product=infinite|Owner=...|Type=...|StartDate=YYYY-MM-DD|EndDate=YYYY-MM-DD|Created=YYYY-MM-DD|KeyFormat=2|S=<base64url signature>
 *
 * The signature covers everything before `|S=`. `KeyFormat` is the format of the
 * key, not a version of Infinite Table.
 */
export const decode = (
  licenseKey: string,
  publicKeyBase64Url: string = INFINITE_PUBLIC_KEY,
): LicenseDetails => {
  licenseKey = (licenseKey ?? '').trim();
  const sigMarker = '|S=';
  const sigIdx = licenseKey.lastIndexOf(sigMarker);
  if (sigIdx === -1) {
    throw 'Invalid license';
  }

  const body = licenseKey.slice(0, sigIdx);
  const encodedSig = licenseKey.slice(sigIdx + sigMarker.length);
  if (!body || !encodedSig || encodedSig.includes('|')) {
    throw 'Invalid license';
  }

  let signature: Uint8Array;
  let publicKey: Uint8Array;
  try {
    signature = decodeBase64Url(encodedSig);
    publicKey = decodeBase64Url(publicKeyBase64Url);
  } catch {
    throw 'Invalid license';
  }

  if (!verifyEd25519(signature, utf8ToBytes(body), publicKey)) {
    throw 'Invalid license';
  }

  const fields = new Map<string, string>();
  for (const part of body.split('|')) {
    const eq = part.indexOf('=');
    if (eq <= 0) {
      throw 'Invalid license';
    }
    const name = part.slice(0, eq);
    const rawVal = part.slice(eq + 1);
    if (fields.has(name) || name === 'S') {
      throw 'Invalid license';
    }
    try {
      fields.set(name, decodeURIComponent(rawVal));
    } catch {
      throw 'Invalid license';
    }
  }

  if (
    fields.get('KeyFormat') !== KEY_FORMAT ||
    fields.get('Product') !== 'infinite'
  ) {
    throw 'Invalid license';
  }

  const owner = fields.get('Owner')?.trim();
  const type = fields.get('Type')?.trim();
  const startStr = fields.get('StartDate');
  const endStr = fields.get('EndDate');
  const createdStr = fields.get('Created');

  if (
    !owner ||
    !type ||
    !isValidIsoDate(startStr) ||
    !isValidIsoDate(endStr) ||
    endStr < startStr ||
    !isValidIsoDate(createdStr)
  ) {
    throw 'Invalid license';
  }

  const seatsRaw = fields.get('Seats');
  let count = 0;
  if (seatsRaw !== undefined) {
    const parsedSeats = Number(seatsRaw);
    if (!Number.isInteger(parsedSeats) || parsedSeats < 1) {
      throw 'Invalid license';
    }
    count = parsedSeats;
  }

  const majorRaw = fields.get('Major');
  let major: number | undefined;
  if (majorRaw !== undefined) {
    const parsedMajor = Number(majorRaw);
    if (!Number.isInteger(parsedMajor) || parsedMajor < 1) {
      throw 'Invalid license';
    }
    major = parsedMajor;
  }

  const hostSelector = fields.get('Host')?.trim() || undefined;
  const trialField = fields.get('Trial');
  if (
    trialField !== undefined &&
    trialField !== 'true' &&
    trialField !== 'false'
  ) {
    throw 'Invalid license';
  }

  return {
    distribution: type === 'distribution',
    count,
    start: new Date(startStr),
    end: new Date(endStr),
    owner,
    type,
    timestamp: new Date(createdStr).getTime(),
    trial: trialField === 'true' || type === 'trial',
    ref: fields.get('Ref') ?? '',
    hostSelector,
    major,
  };
};

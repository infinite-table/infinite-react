import { crc32_compute_string } from './crc32';
import { decodeBase64Url, utf8ToBytes, verifyEd25519 } from './ed25519';
import { LicenseDetails } from './LicenseDetails';

/** Infinite Table Ed25519 public key (32 bytes, base64url). */
export const INFINITE_PUBLIC_KEY =
  'srgnQaQjpBjBgn0TiblqntwigUbicyyF7tD9VLIsn30';

/**
 * Keys in the previous format (v1) are accepted when their EndDate is not
 * after this date. It has to cover every v1 key that was sold: they last a
 * year, so www/license-worker has to make signed keys from 2027-03-31 at the
 * latest.
 */
export const V1_MAX_END_DATE = '2028-03-31';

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

export const fieldsToLicenseDetails = (
  fields: { name: string; value: string }[],
): LicenseDetails => {
  const fieldsMap = fields.reduce((acc, field) => {
    acc.set(field.name, field.value);
    return acc;
  }, new Map<string, string>());

  const endStr = fieldsMap.get('EndDate') ?? '';
  if (!isValidIsoDate(endStr) || endStr > V1_MAX_END_DATE) {
    throw 'Invalid license';
  }

  const startStr = fieldsMap.get('StartDate') ?? '';
  const start = new Date(startStr);
  const end = new Date(endStr);
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
    throw 'Invalid license';
  }

  const details: LicenseDetails = {
    distribution: fieldsMap.get('Type') === 'distribution',
    count: fieldsMap.get('DevCount') ? Number(fieldsMap.get('DevCount')) : 0,
    start,
    end,
    owner: fieldsMap.get('Owner')!,
    type: fieldsMap.get('Type')!,
    timestamp: fieldsMap.get('TS') ? Number(fieldsMap.get('TS')) : 0,
    trial: fieldsMap.get('Trial') === 'true' ? true : false,
    ref: fieldsMap.get('Ref') ?? '',
  };

  return details;
};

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
 * Checks a license key (readable signed V=2 or legacy v1) and returns both its
 * status and decoded details (when genuine).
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
      [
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
 * Verifies and decodes a human-readable v2 Ed25519-signed license key:
 *   V=2|Product=infinite|Owner=...|Type=...|StartDate=YYYY-MM-DD|EndDate=YYYY-MM-DD|Created=YYYY-MM-DD|S=<base64url sig>
 */
function decodeV2(
  licenseKey: string,
  publicKeyBase64Url: string = INFINITE_PUBLIC_KEY,
): LicenseDetails {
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

  if (fields.get('V') !== '2' || fields.get('Product') !== 'infinite') {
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
}

function decodeV1(licenseKey: string): LicenseDetails {
  let crc: string = '';
  let fields = licenseKey.split('|').map((part) => {
    // split at the first `=` only - values can contain `=`
    // (eg: base64 padding in the Ref field)
    const separatorIndex = part.indexOf('=');
    const name = separatorIndex === -1 ? part : part.slice(0, separatorIndex);
    const value = separatorIndex === -1 ? '' : part.slice(separatorIndex + 1);

    if (name === 'C') {
      crc = value;
    }

    return {
      name,
      value,
    };
  });

  if (!crc) {
    throw 'Invalid license';
  }

  const crcParts = crc.split(',').reverse();

  const overallCrc = crcParts.pop();
  if (crcParts.length !== fields.length - 1) {
    throw 'Invalid license';
  }
  crcParts.forEach((fieldCrc, index) => {
    const field = fields[index];
    if (!field || crc32_compute_string(field.value) !== fieldCrc) {
      throw 'Invalid license';
    }
  });

  const fieldsWithoutC = [...fields];

  fieldsWithoutC.pop();

  const fieldsWithoutCString = fieldsWithoutC
    .map((field) => {
      return `${field.name}=${field.value}`;
    })
    .join('|');

  if (crc32_compute_string(fieldsWithoutCString) !== overallCrc) {
    throw 'Invalid license';
  }

  fields = fields.map((f) => {
    return {
      ...f,
      value: decodeURI(f.value),
    };
  });

  return fieldsToLicenseDetails(fields);
}

export const decode = (
  licenseKey: string,
  publicKeyBase64Url: string = INFINITE_PUBLIC_KEY,
): LicenseDetails => {
  const trimmed = (licenseKey ?? '').trim();
  if (!trimmed) {
    throw 'Invalid license';
  }
  if (trimmed.startsWith('V=2|')) {
    return decodeV2(trimmed, publicKeyBase64Url);
  }
  return decodeV1(trimmed);
};

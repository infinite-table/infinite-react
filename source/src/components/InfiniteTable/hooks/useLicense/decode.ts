import { crc32_compute_string } from './crc32';
import { LicenseDetails } from './LicenseDetails';

export const fieldsToLicenseDetails = (
  fields: { name: string; value: string }[],
): LicenseDetails => {
  const fieldsMap = fields.reduce((acc, field) => {
    acc.set(field.name, field.value);
    return acc;
  }, new Map<string, string>());

  const details: LicenseDetails = {
    distribution: fieldsMap.get('Type') === 'distribution',
    count: fieldsMap.get('DevCount') ? Number(fieldsMap.get('DevCount')) : 0,
    start: new Date(fieldsMap.get('StartDate')!),
    end: new Date(fieldsMap.get('EndDate')!),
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
): 'valid' | 'invalid' | 'expired' => {
  let details: LicenseDetails;

  try {
    details = decode(licenseKey);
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
      return 'invalid';
    }
    logLicenseError(
      [
        `You don't have a valid Infinite Table license`,
        'Please visit infinite-table.com to purchase a license.',
        'Thank you for playing fair!',
      ],
      fn,
    );
    return 'invalid';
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

    return 'expired';
  }

  return 'valid';
};

export const isValidLicense = (
  licenseKey: string = '',
  packageInfo: { publishedAt: number; version: string },
  fn?: (...args: string[]) => void,
) => checkLicense(licenseKey, packageInfo, fn) === 'valid';

export const decode = (licenseKey: string): LicenseDetails => {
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
  crcParts.forEach((fieldCrc, index) => {
    const field = fields[index];
    if (crc32_compute_string(field.value) !== fieldCrc) {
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
};

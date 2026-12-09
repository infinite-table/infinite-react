/*
 * Makes a license key with the private license package, which also saves it
 * to Airtable. The package is a command line tool: it takes its options as
 * arguments, and reads AIRTABLE_API_KEY from process.env.
 */

export type LicenseRequest = {
  owner: string;
  count: number;
  ref?: string;
  /** yyyy-mm-dd; the package's defaults: today, and a year later */
  startDate?: string;
  endDate?: string;
};

type Generator = (args: string[]) => Promise<string>;

let generator: Promise<Generator> | undefined;

/**
 * The package, loaded on the first license. It logs every key it makes, and
 * keeps the console.log it finds when it loads, so it loads with one that
 * drops everything.
 */
function loadGenerator() {
  generator ??= (async () => {
    const log = console.log;
    console.log = () => {};
    try {
      const { getInfiniteTableLicense } = await import(
        '@adaptabletools/infinite-license/bin/infinite-init'
      );
      return getInfiniteTableLicense as Generator;
    } finally {
      console.log = log;
    }
  })();
  return generator;
}

/** yyyy-mm-dd, of a day that exists */
const isDate = (date: unknown) =>
  typeof date === 'string' &&
  /^\d{4}-\d{2}-\d{2}$/.test(date) &&
  !isNaN(Date.parse(date)) &&
  new Date(date).toISOString().startsWith(date);

/**
 * Throws when the request can't make a license. The package itself would
 * call process.exit() instead.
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
  if (endDate && endDate <= (startDate || new Date().toISOString())) {
    throw new Error(`the license would end before it starts: ${endDate}`);
  }
}

/** A new license key, saved to Airtable. */
export async function makeLicense(request: LicenseRequest) {
  checkLicenseRequest(request);
  if (!process.env.AIRTABLE_API_KEY) {
    throw new Error('AIRTABLE_API_KEY is not set');
  }
  const { owner, count, ref, endDate } = request;
  // The package's default is the day it loaded, which a Worker can outlive.
  // The end date's default is a year after the start.
  const startDate = request.startDate || new Date().toISOString().slice(0, 10);
  const generate = await loadGenerator();

  const key = await generate(
    [
      // no questions, no clipboard
      '-f',
      `-o=${owner.trim()}`,
      '-y=universal',
      `--count=${Number(count)}`,
      ref ? `-r=${ref}` : '',
      `-s=${startDate}`,
      endDate ? `-e=${endDate}` : '',
    ].filter(Boolean),
  );
  if (!key) {
    throw new Error('the license package made no key');
  }
  return key;
}

/** `EndDate` of a license key: yyyy-mm-dd. */
export function licenseEndDate(licenseKey: string) {
  const field = licenseKey.split('|').find((x) => x.startsWith('EndDate='));
  return field ? field.slice('EndDate='.length) : '';
}

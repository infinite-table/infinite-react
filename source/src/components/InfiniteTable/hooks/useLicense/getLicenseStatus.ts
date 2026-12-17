import { checkLicenseDetailed, logLicenseError } from './decode';

/**
 * - `valid` - the license key is valid (or the grid does not need one)
 * - `missing` - no license key was given
 * - `invalid` - a license key was given, but it is not a valid key
 * - `expired` - a genuine license key, which expired before this version was published
 *
 * `missing` and `expired` show the "Powered by Infinite Table" footer,
 * `invalid` shows the (red) invalid license footer.
 */
export type LicenseStatus = 'valid' | 'missing' | 'invalid' | 'expired';

export type LicenseCheck = {
  status: LicenseStatus;
  /** Present on valid OEM licenses that constrain the host container selector. */
  hostSelector?: string;
};

/**
 * Verifies whether a mounted grid root element satisfies an OEM license's
 * `hostSelector` constraint.
 */
export function matchesLicenseHostSelector(
  rootElement: Element | null | undefined,
  hostSelector: string | undefined,
): boolean {
  if (!hostSelector) {
    return true;
  }
  if (!rootElement || typeof rootElement.closest !== 'function') {
    return false;
  }
  try {
    return Boolean(rootElement.closest(hostSelector));
  } catch {
    return false;
  }
}

export function logHostMismatchError(fn?: (...args: string[]) => void) {
  logLicenseError(
    [
      `This Infinite Table OEM license is not valid in this host context.`,
      'Please visit infinite-table.com to purchase a license.',
      'Thank you for playing fair!',
    ],
    fn,
  );
}

/**
 * Framework-agnostic license check, shared by the React, Vue and Angular grids.
 * Returns both the status and any post-mount `hostSelector` constraint for OEM
 * licenses.
 */
export function getLicenseCheck(
  licenseKey: string = '',
  options: {
    isDetail: boolean;
    hostElement?: Element | null;
    publicKey?: string;
  },
): LicenseCheck {
  if (options.isDetail) {
    // detail grids are covered by the license of the master grid
    return { status: 'valid' };
  }

  const result = checkLicenseDetailed(
    licenseKey,
    {
      publishedAt: __VERSION_TIMESTAMP__,
      version: __VERSION__,
    },
    undefined,
    options.publicKey ? { publicKey: options.publicKey } : undefined,
  );

  if (result.status === 'invalid' && !licenseKey) {
    return { status: 'missing' };
  }

  if (result.status === 'valid' && result.details?.hostSelector) {
    if (
      options.hostElement &&
      !matchesLicenseHostSelector(
        options.hostElement,
        result.details.hostSelector,
      )
    ) {
      logHostMismatchError();
      return { status: 'invalid' };
    }
    return {
      status: 'valid',
      hostSelector: result.details.hostSelector,
    };
  }

  return { status: result.status };
}

/**
 * Framework-agnostic license check, shared by the React, Vue and Angular grids.
 * Logs to the console when the license is not valid
 * (the free usage note, as info, when there is no key; an error otherwise).
 */
export function getLicenseStatus(
  licenseKey: string = '',
  options: {
    isDetail: boolean;
    hostElement?: Element | null;
    publicKey?: string;
  },
): LicenseStatus {
  return getLicenseCheck(licenseKey, options).status;
}

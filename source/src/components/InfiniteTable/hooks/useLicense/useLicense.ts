import {
  RefObject,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
} from 'react';

import {
  getLicenseCheck,
  LicenseStatus,
  logHostMismatchError,
  matchesLicenseHostSelector,
} from './getLicenseStatus';
import { useMasterRowInfo } from '../../../DataSource/publicHooks/useDataSourceMasterDetailSelector';

const useBrowserLayoutEffect =
  typeof document !== 'undefined' ? useLayoutEffect : useEffect;

export const useLicense = (
  licenseKey: string = '',
  domRef?: RefObject<HTMLElement | null>,
): LicenseStatus => {
  const masterRowInfo = useMasterRowInfo();
  const isDetail = !!masterRowInfo;

  const check = useMemo(
    () => getLicenseCheck(licenseKey, { isDetail }),
    [licenseKey, isDetail],
  );

  const [hostMismatch, setHostMismatch] = useState(false);

  useBrowserLayoutEffect(() => {
    if (check.status !== 'valid' || !check.hostSelector) {
      setHostMismatch(false);
      return;
    }
    const el = domRef?.current;
    if (!el) {
      return;
    }
    const ok = matchesLicenseHostSelector(el, check.hostSelector);
    if (!ok) {
      logHostMismatchError();
    }
    setHostMismatch(!ok);
  }, [check.status, check.hostSelector, domRef]);

  return hostMismatch ? 'invalid' : check.status;
};

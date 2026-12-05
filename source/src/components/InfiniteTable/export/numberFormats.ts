import type { WarningSink } from '../../../utils/xlsx/types';
import { intlToExcelFormat } from '../../../utils/xlsx/intlFormat';
import type { ExcelIntlFormat } from './types';

export type NumberFormatResolver = (
  format: string | ExcelIntlFormat,
  columnId: string | undefined,
) => string | undefined;

/**
 * Turns a number format into an Excel format code: a code is used as given
 * (the writer checks it), `Intl` options are translated once per distinct
 * format and export. `locale` is used by the options that name none (the
 * grid's `locale` prop).
 */
export function createNumberFormatResolver(
  warnings: WarningSink,
  locale?: string,
): NumberFormatResolver {
  const cache = new Map<
    string,
    { code: string | undefined; dropped: boolean }
  >();
  const reported = new Set<string>();

  return (format, columnId) => {
    if (typeof format === 'string') {
      return format;
    }
    if (!format || typeof format !== 'object') {
      return undefined;
    }
    let key: string;
    try {
      key = JSON.stringify(format);
    } catch {
      warnings.add('format-dropped', { count: 1, columnId });
      return undefined;
    }
    let entry = cache.get(key);
    if (!entry) {
      let dropped = false;
      const code = intlToExcelFormat(
        locale && format.locale === undefined ? { ...format, locale } : format,
        () => {
          dropped = true;
        },
      );
      entry = { code, dropped };
      cache.set(key, entry);
    }
    if (entry.dropped) {
      const reportKey = key + '\u0000' + (columnId ?? '');
      if (!reported.has(reportKey)) {
        reported.add(reportKey);
        warnings.add('format-dropped', { count: 1, columnId });
      }
    }
    return entry.code;
  };
}

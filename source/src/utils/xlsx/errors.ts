import type { ExportErrorCode } from '../../components/InfiniteTable/export/types';
import { ERROR_CODES_URL } from '../frameworkDocs';

/**
 * The one error shape of the export functions: a plain Error with
 * `name: 'InfiniteTableExportError'` and a `code`. The message ends with a
 * link to the code's entry in the docs.
 */
export function createExportError(code: ExportErrorCode, message: string) {
  const error = new Error(
    message + ' [' + code + '] See ' + ERROR_CODES_URL + '#' + code,
  ) as Error & { code: ExportErrorCode };
  error.name = 'InfiniteTableExportError';
  error.code = code;
  return error;
}

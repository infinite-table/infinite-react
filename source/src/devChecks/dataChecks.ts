/**
 * DS001: the `data` of a DataSource is a new array or function very often,
 * which is processed (an array) or called (a function) again each time.
 *
 * The timing is measured where the data is loaded (dataSourceEffects.ts,
 * useLoadData.ts), for the DevTools too, in all builds.
 */
import { DEV_HINTS } from './devHints';
import { devWarning } from './devWarning';

export function warnAboutDataChurn(params: {
  /** stands for the DataSource: the same object for as long as it lives */
  dataSource: object;
  data: unknown;
  count: number;
  time: number;
  debugId: string | undefined;
}) {
  const { dataSource, data, count, time, debugId } = params;
  const isFunction = typeof data === 'function';
  devWarning({
    code: 'DS001',
    message: `the "data" of the DataSource was a new ${
      isFunction ? 'function' : 'array'
    } ${count} times in ${time} ms, and each one is ${
      isFunction ? 'called' : 'processed'
    } again.
${DEV_HINTS.keepTheSame('the "data"')}`,
    about: dataSource,
    debugId,
  });
}

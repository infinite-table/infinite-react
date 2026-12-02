import { createExportError } from '../../../utils/xlsx/errors';
import type { GetImperativeApiParam } from '../api/type';

export type ExportContext<T> = GetImperativeApiParam<T>;

/**
 * The first call of every grid-driven export. Reads the grid's context once
 * through the api's own `__getContext` property (it survives a spread copy
 * and a Vue ref), and checks the grid is still mounted.
 */
export function getExportContext<T>(api: unknown): ExportContext<T> {
  const getContext =
    api != null && typeof api === 'object'
      ? (api as { __getContext?: unknown }).__getContext
      : undefined;

  if (typeof getContext !== 'function') {
    throw createExportError(
      'EXPORT007',
      'The first argument is not an Infinite Table api. Pass the api the grid gives you in onReady / (ready) / @ready, or sheet input ({ sheets } or { sheet }).',
    );
  }
  const context = getContext() as ExportContext<T>;
  const state = context.getState();
  if (!state || !state.domRef || !state.domRef.current) {
    throw createExportError(
      'EXPORT007',
      'The grid of this api has been destroyed, so there is nothing to export.',
    );
  }
  return context;
}

function nextFrame(): Promise<void> {
  return new Promise((resolve) => {
    let done = false;
    const finish = () => {
      if (!done) {
        done = true;
        resolve();
      }
    };
    if (typeof requestAnimationFrame === 'function') {
      requestAnimationFrame(finish);
    }
    // a page can get no animation frames (a hidden tab, an off-screen frame)
    setTimeout(finish, 50);
  });
}

/**
 * Waits for the data updates the DataSource batches (updateData,
 * insertData...) to be committed, so the export sees them. The DataSource's
 * promise resolves on the next frame, which can come before the framework
 * has re-derived the rows (React): then the export also waits for the row
 * array to change, for at most 500 ms.
 */
export async function waitForPendingUpdates<T>(context: ExportContext<T>) {
  const pending = context.dataSourceApi.getPendingOperationPromise();
  if (!pending) {
    return;
  }
  const before = context.getDataSourceState().dataArray;
  await pending;
  const start = Date.now();
  while (
    context.getDataSourceState().dataArray === before &&
    Date.now() - start < 500
  ) {
    await nextFrame();
  }
}

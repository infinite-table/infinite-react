import { createExportError } from '../../../utils/xlsx/errors';
import { getExportContext, waitForPendingUpdates } from './context';
import { takeSnapshot, type ExportSnapshot } from './snapshot';

export function throwIfAborted(signal: AbortSignal | undefined) {
  if (signal && signal.aborted) {
    throw signal.reason !== undefined
      ? signal.reason
      : new DOMException('The export was aborted.', 'AbortError');
  }
}

/**
 * The grid-driven start of the async exports: the live-api check, pending
 * updates, then one synchronous snapshot.
 */
export async function snapshotForExport<T>(
  api: unknown,
  signal: AbortSignal | undefined,
): Promise<ExportSnapshot<T>> {
  const context = getExportContext<T>(api);
  await waitForPendingUpdates(context);
  throwIfAborted(signal);
  const snapshot = takeSnapshot(context);
  assertNotLoading(snapshot);
  return snapshot;
}

export function assertNotLoading<T>(snapshot: ExportSnapshot<T>) {
  if (snapshot.loading) {
    throw createExportError(
      'EXPORT003',
      'The data source is still loading. Export once the data has loaded.',
    );
  }
}

export function isSheetsInput(input: unknown): input is { sheets: unknown[] } {
  return (
    input != null &&
    typeof input === 'object' &&
    Array.isArray((input as { sheets?: unknown }).sheets)
  );
}

export function isSheetInput(input: unknown): input is { sheet: object } {
  const sheet =
    input != null && typeof input === 'object'
      ? (input as { sheet?: unknown }).sheet
      : undefined;
  return sheet != null && typeof sheet === 'object';
}

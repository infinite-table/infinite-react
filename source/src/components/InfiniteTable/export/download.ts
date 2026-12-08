import { createExportError } from '../../../utils/xlsx/errors';

/**
 * Fails with EXPORT006 when there is no page to download from.
 */
export function assertCanDownload() {
  if (
    typeof document === 'undefined' ||
    typeof URL === 'undefined' ||
    typeof URL.createObjectURL !== 'function'
  ) {
    throw createExportError(
      'EXPORT006',
      'There is no page to download the file from (no document). Pass download: false and use the returned Blob.',
    );
  }
}

/**
 * The file name to save as: the default for an empty name, and the
 * extension added when the name doesn't end with one of the kept ones.
 */
export function resolveFileName(
  fileName: string | undefined,
  defaultName: string,
  extension: string,
  keptExtensions: string[],
) {
  const name = typeof fileName === 'string' ? fileName.trim() : '';
  if (!name) {
    return defaultName;
  }
  const lower = name.toLowerCase();
  for (const ext of keptExtensions) {
    if (lower.endsWith(ext)) {
      return name;
    }
  }
  return name + extension;
}

/**
 * Saves the Blob through a detached <a download>. The object URL is revoked
 * after 40 seconds.
 */
export function downloadBlob(blob: Blob, fileName: string) {
  assertCanDownload();
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  a.rel = 'noopener';
  a.style.display = 'none';
  // some browsers only follow clicks on connected anchors
  const parent = document.body || document.documentElement;
  parent.appendChild(a);
  a.click();
  parent.removeChild(a);
  setTimeout(() => {
    URL.revokeObjectURL(url);
  }, 40000);
}

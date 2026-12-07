// What the export test pages share, in React, Vue and Angular: the export
// functions of the page's own package on window (for the specs), and the
// grid size. Framework-free: each page passes its own functions in.

export type ExportFunctions = {
  exportToExcel: (input: any, options?: any) => Promise<Blob>;
  exportToCsv: (input: any, options?: any) => Promise<Blob>;
  getExportData: (api: any, options?: any) => any;
};

export type SettledExport =
  | { ok: true; size: number }
  | {
      ok: false;
      error: {
        name: string;
        code?: string;
        message: string;
        isError: boolean;
        isDOMException: boolean;
      };
    };

function describeError(error: any) {
  return {
    name: error?.name,
    code: error?.code,
    message: String(error?.message ?? error),
    isError: error instanceof Error,
    isDOMException:
      typeof DOMException !== 'undefined' && error instanceof DOMException,
  };
}

/**
 * The page's export functions, as `window.__EXPORT__`, with:
 * - `bytes(blob)`: the Blob's bytes as a plain array, which page.evaluate
 *   can return;
 * - `settle(run)`: runs `run` (a function that exports, sync or async) and
 *   describes how it ended, error included.
 */
export function exposeExportFunctions(fns: ExportFunctions) {
  if (typeof window === 'undefined') {
    return;
  }
  (window as any).__EXPORT__ = {
    exportToExcel: fns.exportToExcel,
    exportToCsv: fns.exportToCsv,
    getExportData: fns.getExportData,
    bytes: async (blob: Blob) =>
      Array.from(new Uint8Array(await blob.arrayBuffer())),
    settle: async (run: () => unknown): Promise<SettledExport> => {
      try {
        const result: any = await run();
        return { ok: true, size: result instanceof Blob ? result.size : 0 };
      } catch (error) {
        return { ok: false, error: describeError(error) };
      }
    },
  };
}

export const exportDomProps = {
  style: {
    height: '600px',
    width: '1200px',
    position: 'relative' as const,
  },
};

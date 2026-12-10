import { ERROR_CODES_URL, LOAD_CSS } from '../utils/frameworkDocs';

/** The Angular parts of the development warnings, see devHints.ts. */
export const DEV_HINTS = {
  docsUrl: ERROR_CODES_URL,
  loadCss: LOAD_CSS,
  setHeight: `<infinite-table style="height: 500px" />`,
  tag: (component: 'DataSource' | 'InfiniteTable') =>
    component === 'DataSource' ? '<infinite-data-source>' : '<infinite-table>',
  keepTheValue: (prop: string, _callback: string) =>
    `bind it both ways, [(${prop})]`,
  bind: (prop: string, value: string) => `[${prop}]="${value}"`,
  keepTheSame: (what: string) =>
    `Keep ${what} in a field of your component: a method that the template calls and that creates a new object gives a new one on every change detection.`,
};

/** The Angular parts of the development warnings, see devHints.ts. */
export const DEV_HINTS = {
  docsUrl: 'https://infinite-table.com/angular/docs/reference/error-codes',
  loadCss: `Import it in the global styles of your app (src/styles.css):

  @import '@infinite-table/infinite-angular/index.css';`,
  setHeight: `<infinite-table style="height: 500px" />`,
  tag: (component: 'DataSource' | 'InfiniteTable') =>
    component === 'DataSource' ? '<infinite-data-source>' : '<infinite-table>',
  keepTheValue: (prop: string, _callback: string) =>
    `bind it both ways, [(${prop})]`,
  bind: (prop: string, value: string) => `[${prop}]="${value}"`,
  keepTheSame: (what: string) =>
    `Keep ${what} in a field of your component: a method that the template calls and that creates a new object gives a new one on every change detection.`,
};

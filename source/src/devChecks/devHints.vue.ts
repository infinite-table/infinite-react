/** The Vue parts of the development warnings, see devHints.ts. */
export const DEV_HINTS = {
  docsUrl: 'https://infinite-table.com/vue/docs/reference/error-codes',
  loadCss: `Import it once, where your app starts:

  import '@infinite-table/infinite-vue/index.css';`,
  setHeight: `<InfiniteTable style="height: 500px" />`,
  tag: (component: 'DataSource' | 'InfiniteTable') => `<${component}>`,
  keepTheValue: (prop: string, _callback: string) =>
    `use v-model:${prop}, or listen to "update:${prop}" and update "${prop}" with the value it gets`,
  bind: (prop: string, value: string) => `:${prop}="${value}"`,
  keepTheSame: (what: string) =>
    `Create ${what} in the script, not in the template, so that every render passes the same object.`,
};

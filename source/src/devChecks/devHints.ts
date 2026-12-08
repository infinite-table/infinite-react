/**
 * The parts of the development warnings that are different in each framework.
 * This is the React one, see devHints.vue.ts and devHints.angular.ts.
 */
export const DEV_HINTS = {
  docsUrl: 'https://infinite-table.com/docs/reference/error-codes',
  /** how to load the CSS file */
  loadCss: `Import it once, where your app starts:

  import '@infinite-table/infinite-react/index.css';`,
  /** how to give the grid a height */
  setHeight: `<InfiniteTable domProps={{ style: { height: 500 } }} />`,
};

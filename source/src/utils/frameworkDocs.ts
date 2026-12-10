/**
 * What the messages of the grid tell users that is different in each
 * framework: this is the React one, see frameworkDocs.vue.ts and
 * frameworkDocs.angular.ts. Production code uses it too (the DevTools
 * messages in errorCodes.ts), so it has only these few strings: the rest of
 * the development hints are in devChecks/devHints.ts.
 */

/** the page with every error code; `#CODE` goes to one of them */
export const ERROR_CODES_URL =
  'https://infinite-table.com/docs/reference/error-codes';

/** how to load the CSS file */
export const LOAD_CSS = `Import it once, where your app starts:

  import '@infinite-table/infinite-react/index.css';`;

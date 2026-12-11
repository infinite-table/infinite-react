import { ERROR_CODES_URL, LOAD_CSS } from '../utils/frameworkDocs';

/**
 * The parts of the development warnings that are different in each framework.
 * This is the React one, see devHints.vue.ts and devHints.angular.ts.
 */
export const DEV_HINTS = {
  docsUrl: ERROR_CODES_URL,
  /** how to load the CSS file */
  loadCss: LOAD_CSS,
  /** how to give the grid a height */
  setHeight: `<InfiniteTable domProps={{ style: { height: 500 } }} />`,
  /** how a component is named in a message */
  tag: (component: 'DataSource' | 'InfiniteTable') => `<${component} />`,
  /** how to keep the value of a controlled prop: PROP002 and PROP003 */
  keepTheValue: (prop: string, callback: string) =>
    `pass "${callback}" and update "${prop}" with the value it gets`,
  /** how to pass a prop an object, in a template or JSX: PROP004 */
  bind: (prop: string, value: string) => `${prop}={${value}}`,
  /** how to pass the same object on every render: DS001 and COL002 */
  keepTheSame: (what: string) =>
    `Create ${what} outside of the component, or with useMemo (useCallback for a function), so that every render passes the same object.`,
};

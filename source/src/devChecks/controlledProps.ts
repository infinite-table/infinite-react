/**
 * The checks of the props that have a value and a default (`sortInfo` and
 * `defaultSortInfo`), from the state code that React, Vue and Angular share
 * (components/hooks/useComponentState/managedComponentState.ts):
 * - PROP002: a change of a controlled prop that nothing listens to, which is
 *   dropped;
 * - PROP003: a prop and its default, both passed.
 */
import { DEV_HINTS } from './devHints';
import { devWarning } from './devWarning';
import { componentOfProp } from './misplacedProps';

const upperFirst = (name: string) =>
  name.charAt(0).toUpperCase() + name.slice(1);

function componentName(prop: string) {
  const component = componentOfProp(prop);
  return component ? DEV_HINTS.tag(component) : 'the component';
}

/** PROP003: when a component is created */
export function checkValueAndDefault(
  props: Record<string, unknown>,
  propNames: string[],
) {
  for (const prop of propNames) {
    const defaultProp = `default${upperFirst(prop)}`;
    if (props[prop] === undefined || props[defaultProp] === undefined) {
      continue;
    }
    const component = componentName(prop);
    devWarning({
      code: 'PROP003',
      message: `${component} has both "${prop}" and "${defaultProp}": "${prop}" is used, and "${defaultProp}" is ignored.
Pass one of them: "${prop}" to keep the value yourself (${DEV_HINTS.keepTheValue(
        prop,
        `on${upperFirst(prop)}Change`,
      )}), or "${defaultProp}" to let ${component} keep it.`,
      about: `${component}:${prop}`,
      debugId: props.debugId as string | undefined,
    });
  }
}

/**
 * PROP002: a change of a controlled prop, which nothing listens to. The
 * component shows the value of the prop, so the change has no effect - which
 * is fine for a value that is meant to stay as it is, and a mistake when the
 * change was meant to be kept.
 */
/**
 * The props that the user changes, by clicking, dragging or typing in the
 * grid (or the app, through the api). The grid also sets other props itself,
 * to keep two components in step (the `debugId` of the DataSource): those
 * changes aren't the user's, and are left out.
 */
const CHANGED_BY_THE_USER = new Set([
  // DataSource
  'sortInfo',
  'groupBy',
  'pivotBy',
  'filterValue',
  'rowSelection',
  'cellSelection',
  'treeSelection',
  'groupRowsState',
  'treeExpandState',
  // InfiniteTable
  'columnOrder',
  'columnVisibility',
  'columnSizing',
  'columnPinning',
  'activeRowIndex',
  'activeCellIndex',
  'rowDetailState',
]);

export function warnAboutDroppedChange(params: {
  prop: string;
  callbackName: string;
  value: unknown;
  current: unknown;
  debugId?: string;
}) {
  const { prop, callbackName, value, current, debugId } = params;
  if (!CHANGED_BY_THE_USER.has(prop)) {
    return;
  }
  // the grid can set a prop to a new object with the same content
  if (sameValue(value, current)) {
    return;
  }
  const component = componentName(prop);
  devWarning({
    code: 'PROP002',
    message: `a change of "${prop}" was dropped: ${component} has "${prop}", so it shows that value, and nothing listens to the change.
To keep the change, ${DEV_HINTS.keepTheValue(
      prop,
      callbackName,
    )}. Or pass "default${upperFirst(
      prop,
    )}" instead of "${prop}", to let ${component} keep the value.`,
    about: `${component}:${prop}`,
    debugId,
  });
}

/** for the values of props: primitives, arrays and plain objects */
function sameValue(a: unknown, b: unknown, depth = 0): boolean {
  if (Object.is(a, b)) {
    return true;
  }
  if (depth > 6 || !a || !b || typeof a !== 'object' || typeof b !== 'object') {
    return false;
  }
  if (Array.isArray(a) || Array.isArray(b)) {
    return (
      Array.isArray(a) &&
      Array.isArray(b) &&
      a.length === b.length &&
      a.every((item, index) => sameValue(item, b[index], depth + 1))
    );
  }
  const plain = (value: object) => {
    const proto = Object.getPrototypeOf(value);
    return proto === Object.prototype || proto === null;
  };
  if (!plain(a) || !plain(b)) {
    return false;
  }
  const keys = new Set([...Object.keys(a), ...Object.keys(b)]);
  for (const key of keys) {
    if (
      !sameValue(
        (a as Record<string, unknown>)[key],
        (b as Record<string, unknown>)[key],
        depth + 1,
      )
    ) {
      return false;
    }
  }
  return true;
}

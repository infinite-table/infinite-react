import { DEV_HINTS } from './devHints';
import { devWarning } from './devWarning';

/**
 * PROP004: a prop that was removed in version 10. Code written for older
 * versions still has them, and so does code that a model learned from older
 * docs. TypeScript reports them, but not in JavaScript, in a Vue template or
 * as a static attribute in an Angular template, where they are ignored and
 * nobody says so.
 */

/**
 * By the name in lower case, without dashes: `sortMode`, `sort-mode` (Vue)
 * and `sortmode` (an attribute in an HTML page) are all the same prop.
 * A plain object, so that bundlers drop it from production builds.
 */
const REMOVED_PROPS: Record<
  string,
  { name: string; reload: string; verb: string; byDefault: string }
> = {
  sortmode: {
    name: 'sortMode',
    reload: 'sortInfo',
    verb: 'sort',
    byDefault:
      'sorts in the browser by default (on the server with "lazyLoad" or "livePagination")',
  },
  filtermode: {
    name: 'filterMode',
    reload: 'filterValue',
    verb: 'filter',
    byDefault:
      'filters in the browser by default (on the server with "lazyLoad" or "livePagination")',
  },
  groupmode: {
    name: 'groupMode',
    reload: 'groupBy',
    verb: 'group',
    byDefault:
      'groups in the browser by default (on the server with "lazyLoad")',
  },
};

/**
 * `props`: the props of the component; for Vue, its attributes (what isn't a
 * prop of the component); for Angular, the attributes of its element
 */
export function checkRemovedProps(
  component: 'DataSource' | 'InfiniteTable',
  props: object,
  debugId: string | undefined,
) {
  for (const key of Object.keys(props)) {
    const normalized = key.replace(/-/g, '').toLowerCase();
    const removed = Object.prototype.hasOwnProperty.call(
      REMOVED_PROPS,
      normalized,
    )
      ? REMOVED_PROPS[normalized]
      : undefined;
    const value = (props as Record<string, unknown>)[key];
    if (!removed || value === undefined) {
      continue;
    }
    const { name, reload, verb, byDefault } = removed;
    const replacement = `${DEV_HINTS.bind(
      'shouldReloadData',
      `{ ${reload}: true }`,
    )} on ${DEV_HINTS.tag('DataSource')}`;

    devWarning({
      code: 'PROP004',
      message: `"${name}" was removed in version 10, so ${DEV_HINTS.tag(
        component,
      )} ignores it.
${
  value === 'remote'
    ? `To ${verb} on the server, use ${replacement} instead: the "data" function then gets the "${reload}", and is called again when it changes.`
    : `Remove it: the DataSource ${byDefault}. To ${verb} on the server, use ${replacement}.`
}`,
      about: name,
      debugId,
    });
  }
}

/** the attributes of an element, for Angular */
export function getAttributes(element: unknown): Record<string, string> {
  const attributes: Record<string, string> = {};
  if (typeof Element !== 'undefined' && element instanceof Element) {
    for (let i = 0; i < element.attributes.length; i++) {
      const { name, value } = element.attributes[i];
      attributes[name] = value;
    }
  }
  return attributes;
}

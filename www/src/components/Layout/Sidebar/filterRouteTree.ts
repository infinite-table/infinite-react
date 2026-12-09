import type { RouteItem } from '../useRouteMeta';

const words = (query: string) =>
  query.toLowerCase().split(/\s+/).filter(Boolean);

const matches = (route: RouteItem, query: string[]) => {
  const title = route.title.toLowerCase();
  return query.every((word) => title.includes(word));
};

/**
 * The routes whose title has every word of `query`, with the groups they are
 * in. A group that matches keeps all its pages.
 */
export function filterRouteTree(
  routes: RouteItem[],
  query: string,
): RouteItem[] {
  const queryWords = words(query);
  if (!queryWords.length) {
    return routes;
  }
  const filter = (list: RouteItem[]): RouteItem[] =>
    list.flatMap((route) => {
      if (route.draft) {
        return [];
      }
      if (matches(route, queryWords) || !route.routes) {
        return matches(route, queryWords) ? [route] : [];
      }
      const inside = filter(route.routes);
      return inside.length ? [{ ...route, routes: inside }] : [];
    });
  return filter(routes);
}

/** The path of the first route whose own title matches `query`. */
export function firstMatchPath(
  routes: RouteItem[],
  query: string,
): string | undefined {
  const queryWords = words(query);
  if (!queryWords.length) {
    return undefined;
  }
  const find = (list: RouteItem[]): string | undefined => {
    for (const route of list) {
      if (route.draft) {
        continue;
      }
      if (route.path && matches(route, queryWords)) {
        return route.path;
      }
      const inside = route.routes && find(route.routes);
      if (inside) {
        return inside;
      }
    }
    return undefined;
  };
  return find(routes);
}

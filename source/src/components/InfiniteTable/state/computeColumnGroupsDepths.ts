import type { InfiniteTablePropColumnGroups } from '../types/InfiniteTableProps';
import type { InfiniteTableColumnGroupsDepthsMap } from '../types/InfiniteTableState';
import { devWarning } from '../../../devChecks/devWarning';

export function computeColumnGroupsDepths(
  columnGroups: InfiniteTablePropColumnGroups,
  columnGroupVisibility: Record<string, boolean>,
): InfiniteTableColumnGroupsDepthsMap {
  const map = new Map();

  function isVisible(colGroupId: string) {
    return columnGroupVisibility[colGroupId] !== false;
  }

  Object.keys(columnGroups).forEach((colGroupId) => {
    const colGroup = columnGroups[colGroupId];
    let parentGroupId = colGroup.columnGroup;
    let depth = 0;

    if (!isVisible(colGroupId)) {
      depth = -1;
    }

    while (parentGroupId) {
      const parent = columnGroups[parentGroupId];

      if (!parent) {
        if (__DEV_CHECKS__) {
          devWarning({
            code: 'COL011',
            message: `the column group "${colGroupId}" is in the column group "${parentGroupId}", which isn't in "columnGroups": it is shown at the top level.
Add "${parentGroupId}" to "columnGroups", or check the spelling of its "columnGroup".`,
            about: `${colGroupId}:${parentGroupId}`,
          });
        }
        break;
      }
      if (isVisible(parentGroupId)) {
        depth++;
      }
      parentGroupId = parent.columnGroup;
    }
    map.set(colGroupId, depth);
  });

  return map;
}

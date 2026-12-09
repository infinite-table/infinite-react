import type { InfiniteTableRowInfo } from '../../../utils/groupAndPivot';
import type { WarningSink } from '../../../utils/xlsx/types';
import { getCellStyleCascade } from '../components/InfiniteTableRow/columnCellStyling';
import type { InfiniteTableComputedColumn } from '../types/InfiniteTableColumn';
import type { InfiniteTableComputedColumnGroup } from '../types/InfiniteTableProps';
import type { ExportCellStyle } from './types';

// The grid's own styles in an export (`styles: true`): the same cascade as on
// screen, called with params built for the export (no live UI state, and
// `inExport: true`), restricted to what Excel can show.

const MAPPED: Record<string, true> = {
  color: true,
  backgroundColor: true,
  fontWeight: true,
  fontStyle: true,
  textDecoration: true,
  textDecorationLine: true,
  fontSize: true,
  textAlign: true,
  verticalAlign: true,
  whiteSpace: true,
};

const THEME_VARIABLE = /^var\(\s*--infinite-[\w-]+\s*\)$/;

/**
 * The properties Excel can show, without values that are exactly a theme
 * variable (the theme's look isn't copied this way).
 */
export function pickExportStyle(
  style: Record<string, any> | undefined | null,
): ExportCellStyle | undefined {
  if (!style) {
    return undefined;
  }
  let result: ExportCellStyle | undefined;
  for (const key in style) {
    if (!MAPPED[key] && !key.startsWith('border')) {
      continue;
    }
    if (
      key === 'borderRadius' ||
      key.startsWith('borderImage') ||
      key.endsWith('Radius')
    ) {
      continue;
    }
    const value = style[key];
    if (value === undefined || value === null || value === '') {
      continue;
    }
    if (typeof value === 'string' && THEME_VARIABLE.test(value.trim())) {
      continue;
    }
    if (!result) {
      result = {};
    }
    (result as any)[key === 'textDecorationLine' ? 'textDecoration' : key] =
      value;
  }
  return result;
}

const ALIGN: Record<string, string> = {
  start: 'left',
  center: 'center',
  end: 'right',
};
const VERTICAL_ALIGN: Record<string, string> = {
  start: 'top',
  center: 'middle',
  end: 'bottom',
};

/**
 * The params of rowStyle for an exported row: value, rawValue and field are
 * undefined (rowStyle runs once per row in an export).
 */
export function createRowStyleParams<T>(
  rowInfo: InfiniteTableRowInfo<T>,
  rowIndex: number,
  columnIds: string[],
) {
  return {
    rowInfo,
    isGroupRow: rowInfo.isGroupRow,
    isTreeNode: rowInfo.isTreeNode,
    isParentNode: rowInfo.isTreeNode ? rowInfo.isParentNode : false,
    nodeExpanded:
      rowInfo.isTreeNode && rowInfo.isParentNode ? rowInfo.nodeExpanded : false,
    data: rowInfo.data,
    rowDetailState: false,
    rowSelected: rowInfo.rowSelected,
    rowActive: false,
    value: undefined,
    rawValue: undefined,
    field: undefined,
    rowIndex,
    rowHasSelectedCells: false,
    visibleColumnIds: columnIds,
    allColumnIds: columnIds,
    inExport: true,
  };
}

/**
 * The params of cellStyle, column.style and the align functions for an
 * exported cell.
 */
export function createCellStylingParams<T>(
  rowInfo: InfiniteTableRowInfo<T>,
  column: InfiniteTableComputedColumn<T>,
  value: unknown,
  rawValue: unknown,
) {
  return {
    rowInfo,
    isGroupRow: rowInfo.isGroupRow,
    isTreeNode: rowInfo.isTreeNode,
    isParentNode: rowInfo.isTreeNode ? rowInfo.isParentNode : false,
    nodeExpanded:
      rowInfo.isTreeNode && rowInfo.isParentNode ? rowInfo.nodeExpanded : false,
    data: rowInfo.data,
    rowDetailState: false,
    rowSelected: rowInfo.rowSelected,
    rowActive: false,
    value,
    rawValue,
    field: column.field,
    column,
    rowIndexInHorizontalLayoutPage: null,
    horizontalLayoutPageIndex: null,
    inEdit: false,
    rowHasSelectedCells: false,
    editError: undefined,
    inExport: true,
  } as any;
}

/**
 * The grid's style of a body cell, as an export style (undefined when none).
 */
export function getGridCellStyle<T>(
  rowStyleResult: Record<string, any> | undefined,
  cellStyle: any,
  groupByColumnReference: InfiniteTableComputedColumn<T> | undefined,
  column: InfiniteTableComputedColumn<T>,
  stylingParam: any,
): ExportCellStyle | undefined {
  const cascaded = getCellStyleCascade(
    undefined,
    rowStyleResult as any,
    cellStyle,
    groupByColumnReference,
    column,
    stylingParam,
  );
  let style = pickExportStyle(cascaded as any);

  // alignment only when it is set on the column
  const align = column.align ?? groupByColumnReference?.align;
  if (align !== undefined) {
    const value =
      typeof align === 'function'
        ? align({ isHeader: false, ...stylingParam })
        : align;
    if (value && ALIGN[value]) {
      style = { ...style, textAlign: ALIGN[value] };
    }
  }
  const verticalAlign =
    column.verticalAlign ?? groupByColumnReference?.verticalAlign;
  if (verticalAlign !== undefined) {
    const value =
      typeof verticalAlign === 'function'
        ? verticalAlign({ isHeader: false, ...stylingParam })
        : verticalAlign;
    if (value && VERTICAL_ALIGN[value]) {
      style = { ...style, verticalAlign: VERTICAL_ALIGN[value] };
    }
  }
  return style;
}

/**
 * The grid's style of a column header cell: a static headerStyle object and
 * the header alignment. headerStyle functions take DOM refs, so they aren't
 * called (styles-dropped).
 */
export function getGridHeaderStyle<T>(
  column: InfiniteTableComputedColumn<T>,
  warnings: WarningSink,
): ExportCellStyle | undefined {
  let style: ExportCellStyle | undefined;
  const headerStyle = column.headerStyle;
  if (typeof headerStyle === 'function') {
    warnings.add('styles-dropped', { count: 1, columnId: column.id });
  } else if (headerStyle) {
    style = pickExportStyle(headerStyle as any);
  }
  const align = column.headerAlign ?? column.align;
  if (align !== undefined) {
    const value =
      typeof align === 'function'
        ? (align as any)({ isHeader: true, column, inExport: true })
        : align;
    if (value && ALIGN[value]) {
      style = { ...style, textAlign: ALIGN[value] };
    }
  }
  const verticalAlign = column.verticalAlign;
  if (verticalAlign !== undefined) {
    const value =
      typeof verticalAlign === 'function'
        ? (verticalAlign as any)({ isHeader: true, column, inExport: true })
        : verticalAlign;
    if (value && VERTICAL_ALIGN[value]) {
      style = { ...style, verticalAlign: VERTICAL_ALIGN[value] };
    }
  }
  return style;
}

/**
 * A column group's style (an object, or a function called with the group
 * object the export builds). Only the mapped properties are read: the grid
 * writes its own width and height into static group styles.
 */
export function getGridGroupStyle(
  columnGroup: InfiniteTableComputedColumnGroup,
): ExportCellStyle | undefined {
  const style = columnGroup.style;
  if (!style) {
    return undefined;
  }
  const value =
    typeof style === 'function'
      ? style({ columnGroup, horizontalLayoutPageIndex: null })
      : style;
  return pickExportStyle(value as any);
}

export type ThemeLook = {
  header: ExportCellStyle;
  body: ExportCellStyle;
  oddBody: ExportCellStyle;
};

function firstGradientColor(value: string): string | undefined {
  // a gradient becomes one solid colour: the mix of its stops
  const stops = value.match(/rgba?\([^)]*\)/g);
  if (!stops || !stops.length) {
    return undefined;
  }
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  for (const stop of stops) {
    const parts = stop
      .replace(/rgba?\(|\)/g, '')
      .split(/[\s,/]+/)
      .filter(Boolean)
      .map(Number);
    r += parts[0];
    g += parts[1];
    b += parts[2];
    a += parts.length > 3 ? parts[3] : 1;
  }
  const n = stops.length;
  return `rgba(${Math.round(r / n)}, ${Math.round(g / n)}, ${Math.round(
    b / n,
  )}, ${a / n})`;
}

/**
 * Where the theme is read, and where the colours of the exported styles are
 * resolved: the `theme` option's element, else the grid.
 */
export function getThemeElement(
  theme: boolean | { element?: HTMLElement } | undefined,
  gridElement: HTMLElement | null,
): HTMLElement | null {
  return typeof theme === 'object' && theme && theme.element
    ? theme.element
    : gridElement;
}

/**
 * The grid theme's look, read from the theme variables under `element`:
 * header fill, colour and borders; body fill and colour, the odd-row fill and
 * the cell borders. Undefined when there is no DOM.
 */
export function readThemeLook(
  element: HTMLElement | null,
): ThemeLook | undefined {
  if (
    !element ||
    typeof document === 'undefined' ||
    typeof getComputedStyle !== 'function'
  ) {
    return undefined;
  }
  const probe = document.createElement('div');
  probe.setAttribute('aria-hidden', 'true');
  probe.style.cssText =
    'position:absolute;left:-10000px;top:0;visibility:hidden;pointer-events:none;';
  element.appendChild(probe);
  try {
    const read = (property: string, value: string) => {
      probe.style.setProperty(property, value);
      const computed = getComputedStyle(probe).getPropertyValue(property);
      probe.style.removeProperty(property);
      return computed;
    };
    const background = (variable: string) => {
      const color = read('background-color', `var(${variable})`);
      if (
        color &&
        !/^rgba\(0,\s*0,\s*0,\s*0\)$/.test(color) &&
        color !== 'transparent'
      ) {
        return color;
      }
      const image = read('background-image', `var(${variable})`);
      return image && image !== 'none' ? firstGradientColor(image) : undefined;
    };
    const border = (variable: string) => {
      probe.style.setProperty('border', `var(${variable})`);
      const computed = getComputedStyle(probe);
      const width = computed.getPropertyValue('border-top-width');
      const style = computed.getPropertyValue('border-top-style');
      const color = computed.getPropertyValue('border-top-color');
      probe.style.removeProperty('border');
      return style && style !== 'none' && width && width !== '0px'
        ? `${width} ${style} ${color}`
        : undefined;
    };
    const color = (variable: string) => {
      const value = read('color', `var(${variable})`);
      return value || undefined;
    };

    const compact = (
      style: Record<string, string | undefined>,
    ): ExportCellStyle => {
      const result: ExportCellStyle = {};
      for (const key in style) {
        if (style[key]) {
          (result as any)[key] = style[key];
        }
      }
      return result;
    };

    const headerBorder = border('--infinite-header-cell-border');
    const cellBorder = border('--infinite-cell-border');
    const bodyBackground =
      background('--infinite-row-background') ??
      background('--infinite-background');
    return {
      header: compact({
        fontWeight: 'bold',
        backgroundColor: background('--infinite-header-background'),
        color: color('--infinite-header-color'),
        border: headerBorder,
      }),
      body: compact({
        backgroundColor: bodyBackground,
        color: color('--infinite-cell-color'),
        border: cellBorder,
      }),
      oddBody: compact({
        backgroundColor:
          background('--infinite-row-odd-background') ?? bodyBackground,
        color: color('--infinite-cell-color'),
        border: cellBorder,
      }),
    };
  } finally {
    element.removeChild(probe);
  }
}

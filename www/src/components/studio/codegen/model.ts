/*
 * The framework-neutral part of code generation: from a GridSpec to the
 * module-level declarations (row type, formatters, columns, reducers, ...)
 * and the props of <DataSource> and <InfiniteTable>. Each framework's
 * generator (react.ts, vue.ts, angular.ts) only decides how to write them.
 *
 * Everything the grid receives is a module-level constant, so references
 * stay stable between renders in every framework.
 */

import {
  type ColumnFormat,
  type ColumnSpec,
  FRAMEWORK_PACKAGES,
  type Framework,
  type GridSpec,
  componentName,
  visibleColumns,
} from '../spec';
import { queryUrl } from '../tdgp';

/** a module-level `const name: type = code;` */
export type Decl = {
  name: string;
  type?: string;
  code: string;
  comment?: string;
};

/**
 * A prop of <DataSource> or <InfiniteTable>:
 * - `text`: a string attribute (`primaryKey="id"`);
 * - `ref`: a module-level constant of that name;
 * - `expr`: a JavaScript literal (`false`, `200`).
 */
export type Prop =
  | { name: string; text: string }
  | { name: string; ref: string }
  | { name: string; expr: string };

export type GridModel = {
  framework: Framework;
  packageName: string;
  componentName: string;
  rowTypeName: string;
  /** values imported from the framework package */
  valueImports: string[];
  /** types imported from the framework package */
  typeImports: string[];
  rowType: string;
  /** helper code before the declarations (formatters, reducer functions) */
  helpers: string[];
  decls: Decl[];
  dataSourceProps: Prop[];
  tableProps: Prop[];
  /** the data file for pasted rows, imported as `./<dataModule>` */
  dataFile?: { module: string; code: string };
  /** package-relative CSS files: index.css, theme/<name>.css */
  cssFiles: string[];
  /** the className of the element around the grid */
  wrapperClassName: string;
  /** a CSS rule with the theme variable overrides, scoped to the wrapper */
  varsCss?: string;
  height: number;
};

export const GRID_HEIGHT = 600;

/** the className that scopes the variable overrides */
export const VARS_CLASS_NAME = 'my-grid-theme';

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

/** an object key: `price` or `'unit price'` */
export function key(name: string) {
  return IDENTIFIER.test(name) ? name : quote(name);
}

/**
 * Text that a JSX, Vue or Angular attribute shows as it is: no quotes,
 * escapes, entities, braces (JSX expressions, Angular `{{ }}`) or backticks
 * (the Angular template is a template literal)
 */
const SAFE_ATTRIBUTE = /^[^"'`\\&<>{}$\n]*$/;

export function quote(text: string) {
  return `'${text
    .replace(/\\/g, '\\\\')
    .replace(/'/g, "\\'")
    .replace(/\n/g, '\\n')}'`;
}

/** "orders@2" → "Order", "developers-1k" → "Developer"; "Row" otherwise */
function rowTypeName(spec: GridSpec) {
  const source =
    spec.data.kind === 'tdgp' ? spec.data.dataset.split('@')[0] : '';
  const word = source
    .split(/[^A-Za-z]+/)
    .filter(Boolean)
    .filter((part) => !/^\d|^k$/i.test(part))
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join('');
  if (!word) return 'Row';
  const singular = word.endsWith('ies')
    ? `${word.slice(0, -3)}y`
    : word.endsWith('s') && !word.endsWith('ss')
    ? word.slice(0, -1)
    : word;
  return singular || 'Row';
}

function tsType(column: ColumnSpec) {
  switch (column.type) {
    case 'number':
      return 'number';
    case 'boolean':
      return 'boolean';
    default:
      // dates arrive as ISO strings
      return 'string';
  }
}

/** a formatter helper's name and code, shared by the columns that use the same format */
function formatterHelper(
  format: ColumnFormat,
): { name: string; code: string } | null {
  switch (format.kind) {
    case 'number':
      return {
        name: `formatNumber${format.decimals}`,
        code: `const numberFormat${format.decimals} = new Intl.NumberFormat(undefined, {
  minimumFractionDigits: ${format.decimals},
  maximumFractionDigits: ${format.decimals},
});
const formatNumber${format.decimals} = (value: number | null | undefined) =>
  value == null ? '' : numberFormat${format.decimals}.format(value);`,
      };
    case 'currency': {
      const currency =
        format.currency.toUpperCase().replace(/[^A-Z]/g, '') || 'USD';
      return {
        name: `formatCurrency${currency}`,
        code: `const currencyFormat${currency} = new Intl.NumberFormat(undefined, {
  style: 'currency',
  currency: '${currency}',
});
const formatCurrency${currency} = (value: number | null | undefined) =>
  value == null ? '' : currencyFormat${currency}.format(value);`,
      };
    }
    case 'percent': {
      // 8 → 8% (formatPercent1), or 0.08 → 8% (formatFractionAsPercent1)
      const prefix =
        format.from === 'percent' ? 'formatPercent' : 'formatFractionAsPercent';
      // each helper has its own Intl formatter, so both kinds can sit in one file
      const intl = `${prefix}${format.decimals}Intl`;
      return {
        name: `${prefix}${format.decimals}`,
        code: `const ${intl} = new Intl.NumberFormat(undefined, {
  style: 'percent',
  maximumFractionDigits: ${format.decimals},
});
const ${prefix}${format.decimals} = (value: number | null | undefined) =>
  value == null ? '' : ${intl}.format(${
          format.from === 'percent' ? 'value / 100' : 'value'
        });`,
      };
    }
    case 'date': {
      const style = format.style;
      const Style = `${style[0].toUpperCase()}${style.slice(1)}`;
      const name = `formatDate${Style}`;
      const intl = `dateFormat${Style}`;
      return {
        name,
        code: `const ${intl} = new Intl.DateTimeFormat(undefined, {
  dateStyle: '${style}',
});
const ${name} = (value: string | null | undefined) => {
  if (!value) return '';
  const date = parseDate(value);
  // text that isn't a date is shown as it is
  return Number.isNaN(date.getTime()) ? value : ${intl}.format(date);
};`,
      };
    }
    default:
      return null;
  }
}

const PARSE_DATE_HELPER = `// "2024-09-02" is a calendar date: read it in local time, not as UTC midnight
const parseDate = (value: string) =>
  /^\\d{4}-\\d{2}-\\d{2}$/.test(value) ? new Date(\`\${value}T00:00:00\`) : new Date(value);`;

const REDUCER_HELPERS: Record<string, string> = {
  sum: `const addValue = (total: number, value: number | null) => total + (value ?? 0);`,
  min: `const minValue = (min: number | null, value: number | null) =>
  value == null ? min : min == null ? value : Math.min(min, value);`,
  max: `const maxValue = (max: number | null, value: number | null) =>
  value == null ? max : max == null ? value : Math.max(max, value);`,
  count: `const countRow = (count: number) => count + 1;`,
  avg: `// an average counts only the rows that have a value
type Average = { sum: number; count: number };
const addToAverage = (average: Average, value: number | null) =>
  value == null
    ? average
    : { sum: average.sum + value, count: average.count + 1 };
const averageOf = (average: Average) =>
  average.count ? average.sum / average.count : null;`,
};

function reducerCode(column: ColumnSpec) {
  const field = quote(column.field);
  switch (column.aggregation) {
    case 'sum':
      return `{ field: ${field}, initialValue: 0, reducer: addValue }`;
    case 'avg':
      return `{
    field: ${field},
    initialValue: () => ({ sum: 0, count: 0 }),
    reducer: addToAverage,
    done: averageOf,
  }`;
    case 'min':
      return `{ field: ${field}, initialValue: null, reducer: minValue }`;
    case 'max':
      return `{ field: ${field}, initialValue: null, reducer: maxValue }`;
    case 'count':
      return `{ field: ${field}, initialValue: 0, reducer: countRow }`;
    default:
      return null;
  }
}

function dataLoader(
  spec: GridSpec,
  rowTypeName: string,
): { decl: Decl; dataFile?: GridModel['dataFile'] } {
  const { data } = spec;
  if (data.kind === 'tdgp') {
    return {
      decl: {
        name: 'data',
        type: `DataSourceData<${rowTypeName}>`,
        comment: `the first ${data.limit} rows of ${data.dataset}, from a TDGP server (THE DataGrid Protocol)`,
        code: `() =>
  fetch(${quote(queryUrl(data.url, data.dataset))}, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ limit: ${data.limit} }),
  })
    .then((response) => response.json())
    .then((response: { data: ${rowTypeName}[] }) => response.data)`,
      },
    };
  }
  const rows = data.rows.map((row) => {
    const picked: Record<string, unknown> = {};
    for (const column of spec.columns) {
      picked[column.field] = row[column.field] ?? null;
    }
    return picked;
  });
  return {
    decl: { name: 'data', type: `${rowTypeName}[]`, code: 'rows' },
    dataFile: {
      module: 'data',
      code: `import type { ${rowTypeName} } from './types';

export const rows: ${rowTypeName}[] = ${JSON.stringify(rows, null, 2)};
`,
    },
  };
}

/** the classNames of a theme, a mode and a density */
export function themeClassNames(spec: GridSpec) {
  const { theme } = spec;
  return [
    theme.name !== 'default' ? `infinite-theme-name--${theme.name}` : '',
    `infinite-theme-mode--${theme.mode}`,
    theme.density !== 'comfortable' ? `infinite-density--${theme.density}` : '',
  ]
    .filter(Boolean)
    .join(' ');
}

export function buildModel(spec: GridSpec): GridModel {
  const framework = spec.framework;
  const typeName = rowTypeName(spec);
  const valueImports = new Set<string>();
  const typeImports = new Set<string>(['InfiniteTablePropColumns']);
  const helpers: string[] = [];
  const decls: Decl[] = [];
  const dataSourceProps: Prop[] = [];
  const tableProps: Prop[] = [];
  const { features } = spec;
  const grouped = features.grouping.groupBy.length > 0;

  // the row type
  const rowType = `export type ${typeName} = {
${spec.columns
  .map((column) => {
    const nullable = column.field === spec.primaryKey ? '' : ' | null';
    return `  ${key(column.field)}: ${tsType(column)}${nullable};`;
  })
  .join('\n')}
};`;

  // the data
  const loader = dataLoader(spec, typeName);
  if (loader.decl.type?.startsWith('DataSourceData')) {
    typeImports.add('DataSourceData');
  }
  decls.push(loader.decl);
  dataSourceProps.push({ name: 'data', ref: 'data' });
  if (SAFE_ATTRIBUTE.test(spec.primaryKey)) {
    dataSourceProps.push({ name: 'primaryKey', text: spec.primaryKey });
  } else {
    // a field name with quotes, braces or the like can't be written into a
    // template attribute as it is: it goes in a constant, as a JS string
    decls.push({
      name: 'primaryKey',
      code: quote(spec.primaryKey),
    });
    dataSourceProps.push({ name: 'primaryKey', ref: 'primaryKey' });
  }

  // formatters
  const formatterNames = new Map<string, string>();
  let needsParseDate = false;
  for (const column of spec.columns) {
    const helper = formatterHelper(column.format);
    if (!helper) continue;
    if (!formatterNames.has(helper.name)) {
      helpers.push(helper.code);
      formatterNames.set(helper.name, helper.name);
    }
    if (column.format.kind === 'date') needsParseDate = true;
  }
  if (needsParseDate) {
    helpers.unshift(PARSE_DATE_HELPER);
  }

  // the checkbox column: the group column when grouped, else the first visible one
  const checkbox =
    features.selection.mode === 'multi-row' && features.selection.checkbox;
  const firstVisible = visibleColumns(spec).find(
    (column) =>
      !(
        grouped &&
        features.grouping.hideGroupedColumns &&
        features.grouping.groupBy.includes(column.field)
      ),
  );

  // columns
  const columnEntries = spec.columns.map((column) => {
    const parts: string[] = [`field: ${quote(column.field)}`];
    if (column.header !== column.field)
      parts.push(`header: ${quote(column.header)}`);
    if (column.type === 'number') parts.push(`type: 'number'`);
    if (column.flex) parts.push(`defaultFlex: ${column.flex}`);
    else if (column.width) parts.push(`defaultWidth: ${column.width}`);
    if (column.align && column.align !== 'start')
      parts.push(`align: '${column.align}'`);

    const helper = formatterHelper(column.format);
    if (helper) {
      parts.push(`valueFormatter: ({ value }) => ${helper.name}(value)`);
    } else if (column.format.kind === 'boolean') {
      parts.push(
        `valueFormatter: ({ value }) => (value == null ? '' : value ? ${quote(
          column.format.yes,
        )} : ${quote(column.format.no)})`,
      );
    }
    if (
      features.filtering.enabled &&
      (column.filterable === false ||
        column.type === 'boolean' ||
        column.type === 'date')
    ) {
      parts.push('defaultFilterable: false');
    }
    if (features.editing.enabled && column.field === spec.primaryKey) {
      parts.push('defaultEditable: false');
    }
    if (checkbox && !grouped && column === firstVisible) {
      parts.push('renderSelectionCheckBox: true');
    }
    const body = parts.join(', ');
    const inline = `  ${key(column.field)}: { ${body} },`;
    return inline.length <= 90
      ? inline
      : `  ${key(column.field)}: {\n${parts
          .map((part) => `    ${part},`)
          .join('\n')}\n  },`;
  });
  decls.push({
    name: 'columns',
    type: `InfiniteTablePropColumns<${typeName}>`,
    code: `{\n${columnEntries.join('\n')}\n}`,
  });
  tableProps.push({ name: 'columns', ref: 'columns' });
  tableProps.push({
    name: 'columnDefaultWidth',
    expr: String(features.columnDefaultWidth),
  });

  // sorting
  if (!features.sorting.enabled) {
    tableProps.push({ name: 'columnDefaultSortable', expr: 'false' });
  } else if (features.sorting.multiple || features.sorting.initial.length) {
    typeImports.add('DataSourceSortInfo');
    const entries = features.sorting.initial.map(
      (sort) => `{ field: ${quote(sort.field)}, dir: ${sort.dir} }`,
    );
    decls.push({
      name: 'defaultSortInfo',
      type: `DataSourceSortInfo<${typeName}>`,
      comment: features.sorting.multiple
        ? 'an array: sorting by several columns is on'
        : undefined,
      code: features.sorting.multiple ? `[${entries.join(', ')}]` : entries[0],
    });
    dataSourceProps.push({ name: 'defaultSortInfo', ref: 'defaultSortInfo' });
  }

  // filtering
  if (features.filtering.enabled) {
    typeImports.add('DataSourcePropFilterValue');
    decls.push({
      name: 'defaultFilterValue',
      type: `DataSourcePropFilterValue<${typeName}>`,
      comment:
        'an initial filter value, even an empty one, shows the column filters',
      code: '[]',
    });
    dataSourceProps.push({
      name: 'defaultFilterValue',
      ref: 'defaultFilterValue',
    });
  }

  // grouping and aggregations
  if (grouped) {
    typeImports.add('DataSourceGroupBy');
    decls.push({
      name: 'defaultGroupBy',
      type: `DataSourceGroupBy<${typeName}>[]`,
      code: `[${features.grouping.groupBy
        .map((field) => `{ field: ${quote(field)} }`)
        .join(', ')}]`,
    });
    dataSourceProps.push({ name: 'defaultGroupBy', ref: 'defaultGroupBy' });
    tableProps.push({
      name: 'groupRenderStrategy',
      text: features.grouping.renderStrategy,
    });
    if (features.grouping.hideGroupedColumns) {
      tableProps.push({ name: 'hideColumnWhenGrouped', expr: 'true' });
    }
    if (features.grouping.collapsed) {
      valueImports.add('GroupRowsState');
      decls.push({
        name: 'defaultGroupRowsState',
        comment: 'all groups start collapsed',
        code: `new GroupRowsState({ expandedRows: [], collapsedRows: true })`,
      });
      dataSourceProps.push({
        name: 'defaultGroupRowsState',
        ref: 'defaultGroupRowsState',
      });
    }

    const aggregated = spec.columns.filter(
      (column) =>
        column.aggregation &&
        (column.aggregation === 'count' || column.type === 'number'),
    );
    if (aggregated.length) {
      typeImports.add('DataSourcePropAggregationReducers');
      const used = new Set(aggregated.map((column) => column.aggregation!));
      for (const name of ['sum', 'avg', 'min', 'max', 'count']) {
        if (used.has(name as never)) helpers.push(REDUCER_HELPERS[name]);
      }
      decls.push({
        name: 'aggregationReducers',
        type: `DataSourcePropAggregationReducers<${typeName}>`,
        comment: 'the values group rows show, one per aggregated column',
        code: `{\n${aggregated
          .map((column) => `  ${key(column.field)}: ${reducerCode(column)},`)
          .join('\n')}\n}`,
      });
      dataSourceProps.push({
        name: 'aggregationReducers',
        ref: 'aggregationReducers',
      });
    }
    if (checkbox) {
      typeImports.add('InfiniteTablePropGroupColumn');
      decls.push({
        name: 'groupColumn',
        type: `InfiniteTablePropGroupColumn<${typeName}>`,
        code: `{ renderSelectionCheckBox: true, defaultWidth: 240 }`,
      });
      tableProps.push({ name: 'groupColumn', ref: 'groupColumn' });
    }
  }

  // selection
  if (features.selection.mode !== 'none') {
    dataSourceProps.push({
      name: 'selectionMode',
      text: features.selection.mode,
    });
  }
  if (features.selection.mode === 'multi-row') {
    typeImports.add('DataSourcePropRowSelection_MultiRow');
    decls.push({
      name: 'defaultRowSelection',
      type: 'DataSourcePropRowSelection_MultiRow',
      code: `{ selectedRows: [], defaultSelection: false }`,
    });
    dataSourceProps.push({
      name: 'defaultRowSelection',
      ref: 'defaultRowSelection',
    });
  }

  // editing and keyboard navigation
  if (features.editing.enabled) {
    tableProps.push({ name: 'columnDefaultEditable', expr: 'true' });
  }
  if (features.keyboardNavigation === 'none') {
    tableProps.push({ name: 'keyboardNavigation', expr: 'false' });
  } else if (
    features.keyboardNavigation !== 'cell' ||
    features.selection.mode === 'multi-cell'
  ) {
    tableProps.push({
      name: 'keyboardNavigation',
      text: features.keyboardNavigation,
    });
  }

  // column visibility and pinning
  const hidden = spec.columns.filter((column) => !column.visible);
  if (hidden.length) {
    typeImports.add('InfiniteTablePropColumnVisibility');
    decls.push({
      name: 'defaultColumnVisibility',
      type: 'InfiniteTablePropColumnVisibility',
      comment: 'hidden columns can be shown again from the column menu',
      code: `{ ${hidden
        .map((column) => `${key(column.field)}: false`)
        .join(', ')} }`,
    });
    tableProps.push({
      name: 'defaultColumnVisibility',
      ref: 'defaultColumnVisibility',
    });
  }
  const pinned = spec.columns.filter((column) => column.pinned);
  if (pinned.length) {
    typeImports.add('InfiniteTablePropColumnPinning');
    decls.push({
      name: 'defaultColumnPinning',
      type: 'InfiniteTablePropColumnPinning',
      code: `{ ${pinned
        .map((column) => `${key(column.field)}: '${column.pinned}'`)
        .join(', ')} }`,
    });
    tableProps.push({
      name: 'defaultColumnPinning',
      ref: 'defaultColumnPinning',
    });
  }

  decls.push({
    name: 'domProps',
    comment: 'the grid fills the element around it',
    code: `{ style: { height: '100%' } }`,
  });
  tableProps.push({ name: 'domProps', ref: 'domProps' });
  tableProps.push({ name: 'licenseKey', ref: 'licenseKey' });

  const cssFiles = ['index.css'];
  if (spec.theme.name !== 'default') {
    cssFiles.push(`theme/${spec.theme.name}.css`);
  }

  const vars = Object.entries(spec.theme.vars).filter(
    ([, value]) => value.trim() !== '',
  );
  const varsCss = vars.length
    ? `.${VARS_CLASS_NAME} {\n${vars
        .map(([name, value]) => `  ${name}: ${value};`)
        .join('\n')}\n}\n`
    : undefined;

  return {
    framework,
    packageName: FRAMEWORK_PACKAGES[framework],
    componentName: componentName(spec.title),
    rowTypeName: typeName,
    valueImports: ['DataSource', 'InfiniteTable', ...valueImports],
    typeImports: [...typeImports].sort(),
    rowType,
    helpers,
    decls,
    dataSourceProps,
    tableProps,
    dataFile: loader.dataFile,
    cssFiles,
    wrapperClassName: [themeClassNames(spec), varsCss ? VARS_CLASS_NAME : '']
      .filter(Boolean)
      .join(' '),
    varsCss,
    height: GRID_HEIGHT,
  };
}

/** `const name: Type = code;`, with its comment */
export function declCode(decl: Decl) {
  const comment = decl.comment ? `// ${decl.comment}\n` : '';
  return `${comment}const ${decl.name}${decl.type ? `: ${decl.type}` : ''} = ${
    decl.code
  };`;
}

export type GeneratedFile = {
  /** the path in the user's project, e.g. src/OrdersGrid.tsx */
  path: string;
  language: 'tsx' | 'ts' | 'vue' | 'css' | 'bash';
  code: string;
};

export type GeneratedProject = {
  files: GeneratedFile[];
  install: string;
  notes: string[];
  /** the grid component: its file in `files`, and the name it is exported under */
  component: {
    path: string;
    name: string;
    /** Angular: the component's selector */
    selector?: string;
  };
  packageName: string;
  /** the CSS the grid needs, as import specifiers: the package's index.css, then the theme */
  css: string[];
};

/*
 * GridSpec: the declarative, JSON-serialisable description of a grid that
 * Studio edits. The live preview (runtime.tsx), the code generators
 * (codegen/*) and the share link (share.ts) all start from it.
 *
 * No functions in here, so a spec fits in a URL, a file or a model's output
 * and can be validated. Whatever a spec can't express stays code that the
 * user writes after exporting.
 */

export const GRID_SPEC_VERSION = 1;

export type Framework = 'react' | 'vue' | 'angular';

export const FRAMEWORKS: readonly { id: Framework; label: string }[] = [
  { id: 'react', label: 'React' },
  { id: 'vue', label: 'Vue' },
  { id: 'angular', label: 'Angular' },
];

export const FRAMEWORK_PACKAGES: Record<Framework, string> = {
  react: '@infinite-table/infinite-react',
  vue: '@infinite-table/infinite-vue',
  angular: '@infinite-table/infinite-angular',
};

/** the docs URL prefix of each framework (www/frameworks.json) */
export const FRAMEWORK_DOCS_PREFIX: Record<Framework, string> = {
  react: '',
  vue: '/vue',
  angular: '/angular',
};

export type ColumnType = 'string' | 'number' | 'boolean' | 'date';

export type ColumnFormat =
  | { kind: 'none' }
  | { kind: 'number'; decimals: number }
  | { kind: 'currency'; currency: string }
  /** `from: 'percent'` means 8 shows as 8%; `'fraction'` means 0.08 shows as 8% */
  | { kind: 'percent'; from: 'percent' | 'fraction'; decimals: number }
  | { kind: 'date'; style: 'short' | 'medium' | 'long' }
  | { kind: 'boolean'; yes: string; no: string };

export type Aggregation = 'sum' | 'avg' | 'min' | 'max' | 'count';

export const AGGREGATIONS: readonly { id: Aggregation; label: string }[] = [
  { id: 'sum', label: 'Sum' },
  { id: 'avg', label: 'Average' },
  { id: 'min', label: 'Min' },
  { id: 'max', label: 'Max' },
  { id: 'count', label: 'Count' },
];

export type ColumnAlign = 'start' | 'center' | 'end';
export type ColumnPinning = 'start' | 'end';

export type ColumnSpec = {
  /** the field of the row; also the column id */
  field: string;
  header: string;
  type: ColumnType;
  visible: boolean;
  /** a fixed width in px; ignored when `flex` is set */
  width?: number;
  flex?: number;
  align?: ColumnAlign;
  pinned?: ColumnPinning;
  format: ColumnFormat;
  /** shown on group rows, when the grid is grouped */
  aggregation?: Aggregation;
  /** false turns the column filter off (when filtering is on) */
  filterable?: boolean;
};

export type DataSpec =
  /** a dataset of a TDGP server (THE DataGrid Protocol), loaded once */
  | {
      kind: 'tdgp';
      url: string;
      dataset: string;
      title?: string;
      limit: number;
    }
  /** rows pasted or dropped into Studio */
  | {
      kind: 'inline';
      name: string;
      rows: Record<string, unknown>[];
      /** the share link left the rows out (too big for a URL) */
      omitted?: boolean;
    };

export type SortSpec = { field: string; dir: 1 | -1 };

export type SelectionMode = 'none' | 'single-row' | 'multi-row' | 'multi-cell';

export type KeyboardNavigation = 'cell' | 'row' | 'none';

export type GroupRenderStrategy = 'single-column' | 'multi-column';

export type FeaturesSpec = {
  sorting: {
    enabled: boolean;
    multiple: boolean;
    /** the initial sort; at most one entry when `multiple` is false */
    initial: SortSpec[];
  };
  filtering: { enabled: boolean };
  grouping: {
    groupBy: string[];
    renderStrategy: GroupRenderStrategy;
    /** groups start collapsed */
    collapsed: boolean;
    /** hide the columns the grid is grouped by */
    hideGroupedColumns: boolean;
  };
  selection: { mode: SelectionMode; checkbox: boolean };
  editing: { enabled: boolean };
  keyboardNavigation: KeyboardNavigation;
  columnDefaultWidth: number;
};

export type ThemeMode = 'light' | 'dark';
export type Density = 'compact' | 'comfortable' | 'spacious';

export type ThemeSpec = {
  /** a theme of the library: 'default', 'terminal', 'sheet', ... */
  name: string;
  mode: ThemeMode;
  density: Density;
  /** CSS variable overrides, e.g. { '--infinite-accent-color': '#22c55e' } */
  vars: Record<string, string>;
};

export type GridSpec = {
  v: typeof GRID_SPEC_VERSION;
  framework: Framework;
  /** the grid's name: the exported component and the saved configuration */
  title: string;
  data: DataSpec;
  primaryKey: string;
  columns: ColumnSpec[];
  features: FeaturesSpec;
  theme: ThemeSpec;
};

export const DEFAULT_TDGP_URL = 'https://data.thedatagrid.com';

/** how many rows a TDGP dataset loads when the grid holds all of them */
export const DEFAULT_TDGP_LIMIT = 5000;

export function defaultFeatures(): FeaturesSpec {
  return {
    sorting: { enabled: true, multiple: false, initial: [] },
    filtering: { enabled: false },
    grouping: {
      groupBy: [],
      renderStrategy: 'single-column',
      collapsed: false,
      hideGroupedColumns: true,
    },
    selection: { mode: 'none', checkbox: false },
    editing: { enabled: false },
    keyboardNavigation: 'cell',
    columnDefaultWidth: 160,
  };
}

export function defaultTheme(mode: ThemeMode = 'dark'): ThemeSpec {
  return { name: 'default', mode, density: 'comfortable', vars: {} };
}

/** an empty spec: no data and no columns yet */
export function emptySpec(framework: Framework = 'react'): GridSpec {
  return {
    v: GRID_SPEC_VERSION,
    framework,
    title: 'My grid',
    data: { kind: 'inline', name: 'data', rows: [] },
    primaryKey: '',
    columns: [],
    features: defaultFeatures(),
    theme: defaultTheme(),
  };
}

export function visibleColumns(spec: GridSpec) {
  return spec.columns.filter((column) => column.visible);
}

export function columnByField(spec: GridSpec, field: string) {
  return spec.columns.find((column) => column.field === field);
}

/**
 * Keeps a spec consistent after an edit: drops references to fields that no
 * longer exist, trims the initial sort to one entry for single sorting, and
 * turns the selection checkbox off when the mode has none.
 */
export function normalizeSpec(spec: GridSpec): GridSpec {
  const fields = new Set(spec.columns.map((column) => column.field));
  const { features } = spec;

  let initial = features.sorting.initial.filter((sort) =>
    fields.has(sort.field),
  );
  if (!features.sorting.multiple) {
    initial = initial.slice(0, 1);
  }
  if (!features.sorting.enabled) {
    initial = [];
  }

  const groupBy = features.grouping.groupBy.filter((field) =>
    fields.has(field),
  );
  const checkbox =
    features.selection.mode === 'multi-row'
      ? features.selection.checkbox
      : false;

  return {
    ...spec,
    primaryKey: fields.has(spec.primaryKey)
      ? spec.primaryKey
      : spec.columns[0]?.field ?? '',
    features: {
      ...features,
      sorting: { ...features.sorting, initial },
      grouping: { ...features.grouping, groupBy },
      selection: { ...features.selection, checkbox },
    },
  };
}

/** turns a grid name into a component / file name: "Sales by rep" → SalesByRep */
export function componentName(title: string) {
  const words = title
    .replace(/[^A-Za-z0-9 _-]+/g, ' ')
    .split(/[\s_-]+/)
    .filter(Boolean)
    .map((word) => word[0].toUpperCase() + word.slice(1));
  let name = words.join('') || 'Grid';
  if (/^[0-9]/.test(name)) {
    name = `Grid${name}`;
  }
  return name.endsWith('Grid') ? name : `${name}Grid`;
}

/** "preferredLanguage" / "preferred_language" → "Preferred Language" */
export function humanize(name: string) {
  const spaced = name
    .replace(/[-_.]+/g, ' ')
    .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
    .trim();
  return spaced ? spaced[0].toUpperCase() + spaced.slice(1) : name;
}

/**
 * Checks the shape of a spec read from outside (a share link, a file, a
 * model's output). Returns the problems found; an empty list means the spec
 * can be used.
 */
export function validateSpec(value: unknown): string[] {
  const problems: string[] = [];
  const spec = value as Partial<GridSpec> | null;
  if (!spec || typeof spec !== 'object') {
    return ['not an object'];
  }
  if (spec.v !== GRID_SPEC_VERSION) {
    problems.push(`unknown version ${String(spec.v)}`);
  }
  if (!FRAMEWORKS.some((framework) => framework.id === spec.framework)) {
    problems.push(`unknown framework ${String(spec.framework)}`);
  }
  if (typeof spec.title !== 'string') {
    problems.push('title is not a string');
  }
  const data = spec.data as DataSpec | undefined;
  if (!data || !['tdgp', 'inline'].includes(data.kind)) {
    problems.push('data has no known kind');
  }
  if (!Array.isArray(spec.columns)) {
    problems.push('columns is not an array');
  } else {
    const seen = new Set<string>();
    spec.columns.forEach((column, index) => {
      if (!column || typeof column.field !== 'string' || !column.field) {
        problems.push(`column ${index} has no field`);
        return;
      }
      if (seen.has(column.field)) {
        problems.push(`column ${column.field} is listed twice`);
      }
      seen.add(column.field);
      if (!['string', 'number', 'boolean', 'date'].includes(column.type)) {
        problems.push(`column ${column.field} has an unknown type`);
      }
      if (!column.format || typeof column.format.kind !== 'string') {
        problems.push(`column ${column.field} has no format`);
      }
    });
  }
  if (!spec.features || typeof spec.features !== 'object') {
    problems.push('features is missing');
  }
  if (!spec.theme || typeof spec.theme.name !== 'string') {
    problems.push('theme is missing');
  }
  return problems;
}

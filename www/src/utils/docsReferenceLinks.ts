// The typed links of the docs: a component, and the reference page whose
// entries it links to. One list for what renders them
// (content/new-mdx-components.tsx), what checks them (docsLinkCheck.ts) and
// what writes them as markdown (scripts/generate-llms-docs.js).
//
// Imported by Node scripts as well: no imports, and no TypeScript syntax
// that needs transpiling.

/**
 * The entry is named by the `name` attribute (or, for the `name` ones, by
 * the element's text: `<PropLink>sortInfo</PropLink>`), unless `attribute`
 * says otherwise.
 */
export const DOCS_REFERENCE_LINKS = {
  PropLink: { page: '/docs/reference/infinite-table-props' },
  DPropLink: { page: '/docs/reference/datasource-props' },
  DataSourcePropLink: { page: '/docs/reference/datasource-props' },
  ApiLink: { page: '/docs/reference/api' },
  DApiLink: { page: '/docs/reference/datasource-api' },
  TreeApiLink: { page: '/docs/reference/tree-api' },
  ColumnApiLink: { page: '/docs/reference/column-api' },
  CellApiLink: { page: '/docs/reference/cell-selection-api' },
  RowDetailApiLink: { page: '/docs/reference/row-detail-api' },
  KeyNavApiLink: { page: '/docs/reference/keyboard-navigation-api' },
  HookLink: { page: '/docs/reference/hooks' },
  TypeLink: { page: '/docs/reference/type-definitions' },
  ExportLink: { page: '/docs/reference/export-functions' },
  // <ErrorCodeLink code="API006" />
  ErrorCodeLink: { page: '/docs/reference/error-codes', attribute: 'code' },
  // <ReleaseLink version="10.2.1" />: the release's page, or its section of
  // the index (src/utils/docsReleases.ts)
  ReleaseLink: { page: '/docs/releases', attribute: 'version' },
} as const;

/** JSX attributes that hold a link, by component (`href` on `<a>` is always one). */
export const DOCS_LINK_ATTRIBUTES = {
  YouWillLearnCard: ['path'],
  // on the index of the releases: the release's page
  ReleaseSummary: ['href'],
};

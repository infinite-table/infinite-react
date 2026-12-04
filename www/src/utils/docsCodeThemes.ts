/*
 * The syntax themes of the docs code blocks, for shiki. No Node imports, so
 * client components can use them too (Studio highlights the code it generates
 * in the browser). Re-exported by docsKit.ts.
 */

/** The dark syntax theme of the docs (the palette is also in src/styles/docs-kit.css), as a shiki theme. */
const DOCS_DARK_THEME = {
  name: 'infinite-docs-dark',
  type: 'dark',
  colors: {
    'editor.background': '#101419',
    'editor.foreground': '#ebecf0cc',
  },
  tokenColors: [
    {
      scope: ['comment', 'punctuation.definition.comment'],
      settings: { foreground: '#757575', fontStyle: 'italic' },
    },
    {
      scope: [
        'punctuation',
        'meta.brace',
        'keyword.operator',
        'punctuation.definition.tag',
      ],
      settings: { foreground: '#939293', fontStyle: '' },
    },
    {
      scope: [
        'keyword',
        'storage',
        'keyword.operator.expression',
        'keyword.operator.new',
        'constant.language.import-export-all',
      ],
      settings: { foreground: '#ff6188' },
    },
    {
      scope: ['string', 'punctuation.definition.string'],
      settings: { foreground: '#ffd866' },
    },
    {
      scope: ['constant.numeric', 'constant.language', 'support.constant'],
      settings: { foreground: '#ab9df2' },
    },
    {
      scope: [
        'entity.name.function',
        'support.function',
        'entity.name.tag',
        'support.class.component',
      ],
      settings: { foreground: '#a9dc76' },
    },
    {
      scope: ['meta.object-literal.key', 'variable.other.property'],
      settings: { foreground: '#78dce8', fontStyle: 'italic' },
    },
  ],
};

export const DOCS_CODE_THEMES = {
  light: 'github-light',
  // shiki takes theme objects too; the kit's type only names bundled themes
  dark: DOCS_DARK_THEME as unknown as string,
};

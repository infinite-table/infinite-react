/*
 * Syntax highlighting of the generated code, in the browser, as the docs
 * code blocks are: shiki with the docs themes (utils/docsCodeThemes.ts), dual
 * light/dark colors as CSS variables, and docs-kit's line numbers. This is
 * what docs-kit's `highlightCode` does on the server; its `code` entry also
 * imports Node modules, so it can't be bundled for the browser.
 *
 * shiki loads on first use, with the languages it needs.
 */

import type { ShikiTransformer } from 'shiki';

import { DOCS_CODE_THEMES } from '@www/utils/docsCodeThemes';

import type { Framework } from './spec';

/** the shiki language of a generated file */
export function languageOf(path: string, framework: Framework) {
  if (path.endsWith('.vue')) return 'vue';
  if (path.endsWith('.css')) return 'css';
  if (path.endsWith('.tsx')) return 'tsx';
  // Angular components hold their template in a string: angular-ts highlights it
  if (path.endsWith('.ts'))
    return framework === 'angular' ? 'angular-ts' : 'ts';
  return 'text';
}

/** docs-kit's line numbers: `has-line-numbers` on <pre>, `data-line` on each line (react/styles.css) */
const lineNumbers: ShikiTransformer = {
  name: 'studio:line-numbers',
  pre(node) {
    this.addClassToHast(node, 'has-line-numbers');
  },
  line(node, line) {
    node.properties['data-line'] = String(line);
  },
};

export async function highlight(code: string, lang: string) {
  const { codeToHtml } = await import('shiki');
  return codeToHtml(code, {
    lang,
    themes: DOCS_CODE_THEMES,
    defaultColor: false,
    transformers: [lineNumbers],
  });
}

import path from 'node:path';

import type { FenceDefaults, FenceInfo } from '@thedatagrid/docs-kit/remark';

import {
  DOCS_DEFAULT_FRAMEWORK,
  DOCS_FRAMEWORK_IDS,
  docsFramework,
  type DocsFrameworkId,
} from './docsFrameworksRegistry.ts';

/** Absolute path of the docs content (Next runs from the www folder). */
export const DOCS_CONTENT_DIR = path.join(process.cwd(), 'content');

/**
 * Each framework's demo manifest, written by `npm run build-demos` /
 * `npm run watch-demos` (docs-kit.config.mjs): the React demos in
 * public/gen/demos, their `x.demo.vue` siblings in public/gen/demos/_vue.
 */
export const DOCS_DEMO_MANIFESTS = Object.fromEntries(
  DOCS_FRAMEWORK_IDS.map((id) => [
    id,
    path.join(process.cwd(), docsFramework(id).demoOutDir, 'manifest.json'),
  ]),
) as Record<DocsFrameworkId, string>;

/** The React one: what a page of another framework falls back to. */
export const DOCS_DEMO_MANIFEST = DOCS_DEMO_MANIFESTS[DOCS_DEFAULT_FRAMEWORK];

/** Demo card anchors are `#demo-<title>` (keep in sync with docs-kit.config.mjs). */
export const DOCS_DEMO_ANCHOR_PREFIX = 'demo-';

/**
 * Props every docs-kit fence gets unless it sets its own (`lines=false`,
 * `live=false` turn one off). Used by the remark plugin and the demo builder.
 */
export const DOCS_FENCE_DEFAULTS: FenceDefaults = {
  all: { lines: true },
  demos: { live: true, height: 'default' },
};

/** Preview heights of `height="small" | "default" | "large"`. */
export const DOCS_DEMO_HEIGHTS = { small: 500, default: 650, large: 850 };

// the code themes live in their own module, which client components can import
// too. The .ts extension: the demo builder runs this file in Node
export { DOCS_CODE_THEMES } from './docsCodeThemes.ts';

/** The languages whose code has to be type-checked, so it can't be inline. */
const TYPECHECKED_LANGS = new Set([
  'ts',
  'tsx',
  'js',
  'jsx',
  'typescript',
  'javascript',
]);

/**
 * Fences for the docs-kit pipeline: every `file="…"` fence (`x.demo.tsx`
 * live demos, regions of `x.snippet.tsx` files) and every fence in a
 * type-checked language - an inline one fails the build. Inline fences in
 * other languages (css, sh, json…) go to markdownSnippetTransformer.
 */
export function isDocsKitFence(fence: FenceInfo): boolean {
  return (
    typeof fence.props.file === 'string' ||
    TYPECHECKED_LANGS.has(fence.lang ?? '')
  );
}

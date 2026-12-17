import { vanillaExtractPlugin } from '@vanilla-extract/esbuild-plugin';

import postcss from 'postcss';
import autoprefixer from 'autoprefixer';

/**
 * Check whether a rule only declares `color-scheme` (no `--infinite-*` vars or
 * other properties).
 */
function isColorSchemeOnlyRule(rule: postcss.Rule): boolean {
  let hasColorScheme = false;
  let hasOther = false;
  rule.walkDecls((decl) => {
    if (decl.prop === 'color-scheme') {
      hasColorScheme = true;
    } else {
      hasOther = true;
    }
  });
  return hasColorScheme && !hasOther;
}

/**
 * Extract the `color-scheme`-only host-selector fallbacks (`:where(:root):is(...)`)
 * and explicit forced mode overrides (`html:root.infinite-theme-mode--*`) so
 * they sit outside `@layer infinite-table` while `:where(:root)` and all
 * `--infinite-*` variables stay layered.
 */
function splitUnlayeredColorSchemeRules(css: string): {
  layeredCss: string;
  unlayeredCss: string;
} {
  const root = postcss.parse(css);
  const hostFallbacks: postcss.AtRule[] = [];
  const forcedModeRules: postcss.Rule[] = [];

  root.each((node) => {
    if (
      node.type === 'rule' &&
      isColorSchemeOnlyRule(node) &&
      node.selector.includes('html:root.infinite-theme-mode--')
    ) {
      forcedModeRules.push(node.clone());
      node.remove();
      return;
    }

    if (node.type === 'atrule' && node.name === 'supports') {
      const hoisted: postcss.Rule[] = [];
      node.each((child) => {
        if (
          child.type === 'rule' &&
          isColorSchemeOnlyRule(child) &&
          child.selector.startsWith(':where(:root):is(')
        ) {
          hoisted.push(child.clone());
          child.remove();
        }
      });
      if (hoisted.length > 0) {
        const supportsClone = postcss.atRule({
          name: node.name,
          params: node.params,
        });
        hoisted.forEach((rule) => supportsClone.append(rule));
        hostFallbacks.push(supportsClone);
      }
      if (!node.nodes || node.nodes.length === 0) {
        node.remove();
      }
    }
  });

  // Host fallbacks first, explicit forced mode rules last so explicit
  // `infinite-theme-mode--light` / `--dark` always win on equal specificity.
  const unlayeredRoot = postcss.root();
  hostFallbacks.forEach((node) => unlayeredRoot.append(node));
  forcedModeRules.forEach((node) => unlayeredRoot.append(node));

  return {
    layeredCss: root.toString(),
    unlayeredCss: unlayeredRoot.toString(),
  };
}

async function processCss(css: string) {
  const { layeredCss, unlayeredCss } = splitUnlayeredColorSchemeRules(css);
  const combined = unlayeredCss
    ? `@layer infinite-table {\n${layeredCss}\n}\n${unlayeredCss}`
    : `@layer infinite-table {\n  ${layeredCss}\n}`;

  const result = await postcss([autoprefixer]).process(combined, {
    from: undefined /* suppress source map warning */,
  });

  return result.css;
}

export const vanillaConfig = vanillaExtractPlugin({
  processCss,
  identifiers: 'short',
});

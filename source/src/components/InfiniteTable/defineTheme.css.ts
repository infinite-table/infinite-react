import { globalStyle, GlobalStyleRule } from '@vanilla-extract/css';

import {
  combineLightDarkVars,
  HOST_DARK_SELECTORS,
  HOST_LIGHT_SELECTORS,
  SUPPORTS_LIGHT_DARK,
  SUPPORTS_NOT_LIGHT_DARK,
} from './combineLightDarkVars';
import {
  getThemeGlobalSelector,
  getThemeModeCls,
  getThemeNameCls,
} from './getThemeGlobalSelectors';

function getDarkOnlyExtras(
  lightStyles: GlobalStyleRule,
  darkStyles: GlobalStyleRule,
): GlobalStyleRule {
  const extras: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(darkStyles)) {
    if (key === 'vars') continue;
    if (
      JSON.stringify((lightStyles as Record<string, unknown>)[key]) !==
      JSON.stringify(value)
    ) {
      extras[key] = value;
    }
  }
  const lightVars = (lightStyles.vars ?? {}) as Record<string, unknown>;
  const darkVars = (darkStyles.vars ?? {}) as Record<string, unknown>;
  const diffVars: Record<string, string> = {};
  for (const [key, value] of Object.entries(darkVars)) {
    if (
      value !== undefined &&
      String(lightVars[key]).trim() !== String(value).trim()
    ) {
      diffVars[key] = String(value);
    }
  }
  return {
    ...(extras as GlobalStyleRule),
    ...(Object.keys(diffVars).length > 0 ? { vars: diffVars } : null),
  };
}

export function defineTheme(
  themeName: string,
  styles: {
    lightStyles: GlobalStyleRule;
    darkStyles?: GlobalStyleRule;
  },
) {
  const nameCls = getThemeNameCls(themeName);
  const lightModeCls = getThemeModeCls('light');
  const baseSelector = `.${nameCls}:root, .${nameCls}`;

  // Base light styles + any shared structural rules. Note: does NOT declare
  // `color-scheme: light dark`, so the theme inherits `color-scheme` from
  // `:root` or any ancestor container.
  globalStyle(baseSelector, styles.lightStyles);

  if (styles.darkStyles) {
    const lightVars = (styles.lightStyles.vars ?? {}) as Record<
      string,
      string | number
    >;
    const darkVars = (styles.darkStyles.vars ?? {}) as Record<
      string,
      string | number
    >;
    const adaptiveVars = combineLightDarkVars(lightVars, darkVars);
    const darkRule = getDarkOnlyExtras(styles.lightStyles, styles.darkStyles);

    // Modern browsers: `light-dark()` automatically follows the inherited
    // `color-scheme` (OS preference, host `color-scheme`, scoped containers,
    // or common host selectors).
    globalStyle(baseSelector, {
      '@supports': {
        [SUPPORTS_LIGHT_DARK]: {
          vars: adaptiveVars,
        },
      },
    });

    // Older browsers (without `light-dark()`): fall back to OS
    // `prefers-color-scheme: dark` and common host dark selectors on `:root`.
    // `:where(...)` keeps specificity at (0, 1, 0) so explicit mode classes win.
    const notLightRoot = `:where(:root:not(.${lightModeCls}, ${HOST_LIGHT_SELECTORS.join(
      ', ',
    )}))`;
    const hostDarkRoot = `:where(:root:is(${HOST_DARK_SELECTORS.join(
      ', ',
    )}):not(.${lightModeCls}))`;

    globalStyle(`${notLightRoot} .${nameCls}, .${nameCls}${notLightRoot}`, {
      '@supports': {
        [SUPPORTS_NOT_LIGHT_DARK]: {
          '@media': {
            '(prefers-color-scheme: dark)': darkRule,
          },
        },
      },
    });

    globalStyle(`${hostDarkRoot} .${nameCls}, .${nameCls}${hostDarkRoot}`, {
      '@supports': {
        [SUPPORTS_NOT_LIGHT_DARK]: darkRule,
      },
    });

    // Explicit mode classes for older browsers without `light-dark()`.
    // In modern browsers, `.infinite-theme-mode--light` / `--dark` flip
    // `color-scheme`, which automatically resolves the `light-dark()` tokens
    // above and keeps nested `color-scheme` containers working.
    globalStyle(getThemeGlobalSelector(themeName, 'light'), {
      '@supports': {
        [SUPPORTS_NOT_LIGHT_DARK]: {
          colorScheme: 'light',
          ...styles.lightStyles,
        },
      },
    });

    globalStyle(getThemeGlobalSelector(themeName, 'dark'), {
      '@supports': {
        [SUPPORTS_NOT_LIGHT_DARK]: {
          colorScheme: 'dark',
          ...styles.darkStyles,
        },
      },
    });
  } else {
    globalStyle(getThemeGlobalSelector(themeName, 'light'), {
      colorScheme: 'light',
      ...styles.lightStyles,
    });
  }
}

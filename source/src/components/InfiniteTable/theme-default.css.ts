import { globalStyle } from '@vanilla-extract/css';

import {
  combineLightDarkVars,
  HOST_DARK_SELECTORS,
  HOST_LIGHT_SELECTORS,
  SUPPORTS_LIGHT_DARK,
  SUPPORTS_NOT_LIGHT_DARK,
} from './combineLightDarkVars';
import { LightVars as LightTheme } from './vars-default-light.css';
import { DarkVars as DarkTheme } from './vars-default-dark.css';
import { defineTheme } from './defineTheme.css';
import { getThemeModeCls } from './getThemeGlobalSelectors';

const lightModeCls = getThemeModeCls('light');
const darkModeCls = getThemeModeCls('dark');

const adaptiveDefaultVars = combineLightDarkVars(
  LightTheme as Record<string, string | number>,
  DarkTheme as Record<string, string | number>,
);

// Base light tokens on `:root` (inside `@layer infinite-table`).
globalStyle(':root', {
  //@ts-ignore
  vars: LightTheme,
});

// Modern browsers: declare `color-scheme: light dark` at (0, 0, 0) specificity
// inside `@layer infinite-table` so any host `color-scheme` wins automatically,
// and use `light-dark()` tokens so the grid follows OS preference, host
// `color-scheme`, or scoped containers with zero extra classes or JS.
globalStyle(':where(:root)', {
  '@supports': {
    [SUPPORTS_LIGHT_DARK]: {
      colorScheme: 'light dark',
    },
  },
});

globalStyle(':root', {
  '@supports': {
    [SUPPORTS_LIGHT_DARK]: {
      vars: adaptiveDefaultVars,
    },
  },
});

// Older browsers (without `light-dark()`): fall back to OS
// `prefers-color-scheme: dark`, common host dark selectors on `:root`, and
// concrete light/dark variables on explicit `infinite-theme-mode--*` classes.
// In modern browsers, explicit mode classes only switch `color-scheme` (below),
// so `light-dark()` tokens keep working for scoped `color-scheme` containers
// and `:root` `light-dark()` user overrides.
globalStyle(
  `:root:where(:not(.${lightModeCls}, ${HOST_LIGHT_SELECTORS.join(', ')}))`,
  {
    '@supports': {
      [SUPPORTS_NOT_LIGHT_DARK]: {
        '@media': {
          '(prefers-color-scheme: dark)': {
            colorScheme: 'dark',
            vars: DarkTheme,
          },
        },
      },
    },
  },
);

globalStyle(
  `:root:where(:is(${HOST_DARK_SELECTORS.join(', ')}):not(.${lightModeCls}))`,
  {
    '@supports': {
      [SUPPORTS_NOT_LIGHT_DARK]: {
        colorScheme: 'dark',
        vars: DarkTheme,
      },
    },
  },
);

globalStyle(`.${lightModeCls}, .${lightModeCls}:root`, {
  '@supports': {
    [SUPPORTS_NOT_LIGHT_DARK]: {
      colorScheme: 'light',
      //@ts-ignore
      vars: LightTheme,
    },
  },
});

globalStyle(`.${darkModeCls}, .${darkModeCls}:root`, {
  '@supports': {
    [SUPPORTS_NOT_LIGHT_DARK]: {
      colorScheme: 'dark',
      vars: DarkTheme,
    },
  },
});

defineTheme('default', {
  lightStyles: {
    //@ts-ignore
    vars: LightTheme,
  },
  darkStyles: {
    vars: DarkTheme,
  },
});

// Fallback for host switchers that toggle a common selector on `<html>` without
// setting `color-scheme`. Hoisted outside `@layer infinite-table` by
// `tsup-vanilla-extract-config.ts`: specificity (0, 1, 0) beats bare element
// rules like `html { color-scheme: dark }` while yielding to explicit host
// rules (e.g. `html.dark`) and Infinite Table's explicit mode classes below.
globalStyle(`:where(:root):is(${HOST_DARK_SELECTORS.join(', ')})`, {
  '@supports': {
    [SUPPORTS_LIGHT_DARK]: {
      colorScheme: 'dark',
    },
  },
});

globalStyle(`:where(:root):is(${HOST_LIGHT_SELECTORS.join(', ')})`, {
  '@supports': {
    [SUPPORTS_LIGHT_DARK]: {
      colorScheme: 'light',
    },
  },
});

// Unlayered `color-scheme` so explicit `infinite-theme-mode--*` classes beat a
// host site's unlayered `color-scheme` (hoisted outside `@layer infinite-table`
// by `tsup-vanilla-extract-config.ts`).
globalStyle(`html:root.${lightModeCls}, .${lightModeCls}`, {
  colorScheme: 'light',
});

globalStyle(`html:root.${darkModeCls}, .${darkModeCls}`, {
  colorScheme: 'dark',
});

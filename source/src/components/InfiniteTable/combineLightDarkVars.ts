import { ThemeVars } from './vars.css';

export const SUPPORTS_LIGHT_DARK = '(color: light-dark(white, black))';
export const SUPPORTS_NOT_LIGHT_DARK = 'not (color: light-dark(white, black))';

export const HOST_DARK_SELECTORS = [
  '.dark',
  "[data-theme='dark']",
  "[data-bs-theme='dark']",
  "[data-color-mode='dark']",
] as const;

export const HOST_LIGHT_SELECTORS = [
  '.light',
  "[data-theme='light']",
  "[data-bs-theme='light']",
  "[data-color-mode='light']",
] as const;

const BORDER_SHORTHAND_RE =
  /^(\S+)\s+(solid|dashed|dotted|double|groove|ridge|inset|outset)\s+(.+)$/;

/** Split top-level comma-separated arguments while respecting nested parens. */
function splitTopLevelCommas(str: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let start = 0;
  for (let i = 0; i < str.length; i++) {
    const ch = str[i];
    if (ch === '(') depth++;
    else if (ch === ')') depth--;
    else if (ch === ',' && depth === 0) {
      parts.push(str.slice(start, i).trim());
      start = i + 1;
    }
  }
  parts.push(str.slice(start).trim());
  return parts;
}

function unwrapLinearGradient(
  val: string,
): { direction: string; stops: string[] } | null {
  if (!val.startsWith('linear-gradient(') || !val.endsWith(')')) {
    return null;
  }
  const parts = splitTopLevelCommas(val.slice('linear-gradient('.length, -1));
  if (parts.length < 3) {
    return null;
  }
  return { direction: parts[0], stops: parts.slice(1) };
}

/**
 * `inherit` is a CSS-wide keyword, not a `<color>`, so it is invalid inside
 * `light-dark()`. For `color` properties, `currentColor` resolves to the same
 * inherited color while remaining a valid `<color>` token.
 */
function normalizeColorOperand(val: string): string {
  return val === 'inherit' ? 'currentColor' : val;
}

/**
 * Combine a light-mode and dark-mode CSS value into a single adaptive value
 * using CSS `light-dark()`. Handles standalone `<color>` values, `color-mix()`,
 * `<width> <style> <color>` border shorthands, and `linear-gradient()` stops.
 */
export function combineLightDarkValue(
  lightVal: string,
  darkVal: string,
): string {
  const light = lightVal.trim();
  const dark = darkVal.trim();
  if (light === dark) {
    return light;
  }

  const lightBorder = BORDER_SHORTHAND_RE.exec(light);
  const darkBorder = BORDER_SHORTHAND_RE.exec(dark);
  if (
    lightBorder &&
    darkBorder &&
    lightBorder[1] === darkBorder[1] &&
    lightBorder[2] === darkBorder[2]
  ) {
    return `${lightBorder[1]} ${lightBorder[2]} ${combineLightDarkValue(
      lightBorder[3],
      darkBorder[3],
    )}`;
  }

  const lightGrad = unwrapLinearGradient(light);
  const darkGrad = unwrapLinearGradient(dark);
  if (
    lightGrad &&
    darkGrad &&
    lightGrad.direction === darkGrad.direction &&
    lightGrad.stops.length === darkGrad.stops.length
  ) {
    const stops = lightGrad.stops.map((l, i) =>
      combineLightDarkValue(l, darkGrad.stops[i]),
    );
    return `linear-gradient(${lightGrad.direction}, ${stops.join(', ')})`;
  }

  return `light-dark(${normalizeColorOperand(light)}, ${normalizeColorOperand(
    dark,
  )})`;
}

/**
 * Returns only the CSS variable overrides needed for adaptive (`light-dark()`)
 * mode: `--infinite-theme-mode: auto` plus every variable whose light and dark
 * values differ, combined via `combineLightDarkValue`.
 */
export function combineLightDarkVars(
  lightVars: Record<string, string | number>,
  darkVars: Record<string, string | number>,
): Record<string, string> {
  const result: Record<string, string> = {
    [ThemeVars.themeMode]: 'auto',
  };

  const keys = new Set([...Object.keys(lightVars), ...Object.keys(darkVars)]);
  for (const key of keys) {
    if (key === ThemeVars.themeMode) {
      continue;
    }
    const rawLight = lightVars[key];
    const rawDark = darkVars[key] ?? rawLight;
    if (rawLight === undefined || rawDark === undefined) {
      continue;
    }
    const lightStr = String(rawLight).trim();
    const darkStr = String(rawDark).trim();
    if (lightStr === darkStr) {
      continue;
    }
    result[key] = combineLightDarkValue(lightStr, darkStr);
  }

  return result;
}

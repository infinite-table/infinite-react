import type { WarningSink } from '../../../utils/xlsx/types';
import type { ExportCellStyle } from './types';

// Resolves the CSS values of a style returned by the `cell` and `header`
// callbacks into the forms the xlsx writer reads (px lengths and rgb()
// colours), through one hidden probe element under the grid. DOM reads are
// bounded by the distinct styles of an export, never per cell.

const DIRECT_COLOR =
  /^(#[0-9a-f]{3}|#[0-9a-f]{6}|rgba?\([^)]*\)|transparent)$/i;
const DIRECT_LENGTH = /^-?\d*\.?\d+(px|pt)?$/i;
const COLOR_FUNCTION =
  /^color\(srgb\s+([\d.e+-]+)\s+([\d.e+-]+)\s+([\d.e+-]+)(?:\s*\/\s*([\d.e+-]+%?))?\s*\)$/i;

const COLOR_PROPERTIES: Record<string, true> = {
  color: true,
  backgroundColor: true,
  borderColor: true,
  borderTopColor: true,
  borderRightColor: true,
  borderBottomColor: true,
  borderLeftColor: true,
};

const BORDER_SIDES = ['Top', 'Right', 'Bottom', 'Left'];

function isDirect(property: string, value: unknown): boolean {
  if (value === undefined || value === null) {
    return true;
  }
  if (typeof value === 'number') {
    return true;
  }
  const text = String(value).trim();
  if (COLOR_PROPERTIES[property]) {
    return DIRECT_COLOR.test(text);
  }
  if (property === 'fontSize' || /Width$/.test(property)) {
    return DIRECT_LENGTH.test(text);
  }
  if (property.startsWith('border')) {
    // a shorthand: "1px solid #ccc" is read by the writer as it is
    const parts = text.split(/\s+(?![^(]*\))/);
    return parts.every(
      (p) =>
        DIRECT_LENGTH.test(p) ||
        DIRECT_COLOR.test(p) ||
        /^(none|hidden|solid|dashed|dotted|double|groove|ridge|inset|outset|thin|medium|thick)$/i.test(
          p,
        ),
    );
  }
  return true;
}

function clamp01(n: number) {
  return Math.max(0, Math.min(1, n));
}

/**
 * A computed colour as rgb()/rgba(): computed styles give rgb() for most
 * colours and color(srgb …) for some (color-mix, wide-gamut forms).
 */
function normalizeComputedColor(value: string): string | undefined {
  const text = value.trim();
  if (DIRECT_COLOR.test(text)) {
    return text;
  }
  const match = COLOR_FUNCTION.exec(text);
  if (match) {
    const r = Math.round(clamp01(+match[1]) * 255);
    const g = Math.round(clamp01(+match[2]) * 255);
    const b = Math.round(clamp01(+match[3]) * 255);
    let a = 1;
    if (match[4] !== undefined) {
      a = match[4].endsWith('%') ? parseFloat(match[4]) / 100 : +match[4];
    }
    return a >= 1
      ? `rgb(${r}, ${g}, ${b})`
      : `rgba(${r}, ${g}, ${b}, ${clamp01(a)})`;
  }
  return undefined;
}

function toKebab(property: string) {
  return property.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase());
}

export type StyleResolver = {
  resolve(
    style: ExportCellStyle | null | undefined,
  ): ExportCellStyle | null | undefined;
  dispose(): void;
};

/**
 * @param gridElement where the probe goes, so theme variables and inherited
 * values resolve as in the grid (or under the `theme` option's element).
 * Without it (no DOM, or a detached element) the values are passed on as
 * given and the writer drops the forms it can't read.
 */
export function createStyleResolver(
  gridElement: HTMLElement | null,
  warnings: WarningSink,
): StyleResolver {
  const cache = new Map<string, ExportCellStyle>();
  let probe: HTMLElement | null = null;
  const canProbe =
    !!gridElement &&
    typeof document !== 'undefined' &&
    typeof getComputedStyle === 'function' &&
    gridElement.isConnected !== false;

  const getProbe = () => {
    if (!probe && canProbe) {
      probe = document.createElement('div');
      probe.setAttribute('aria-hidden', 'true');
      probe.style.cssText =
        'position:absolute;left:-10000px;top:0;visibility:hidden;pointer-events:none;';
      gridElement!.appendChild(probe);
    }
    return probe;
  };

  const readColor = (el: HTMLElement, property: string, value: string) => {
    const kebab = toKebab(property);
    el.style.setProperty(kebab, value);
    let computed = getComputedStyle(el).getPropertyValue(kebab);
    let normalized = normalizeComputedColor(computed);
    if (!normalized) {
      // re-read through color-mix, which computes to color(srgb …)
      el.style.setProperty(kebab, `color-mix(in srgb, ${value}, ${value})`);
      computed = getComputedStyle(el).getPropertyValue(kebab);
      normalized = normalizeComputedColor(computed);
    }
    el.style.removeProperty(kebab);
    return normalized;
  };

  const readLength = (el: HTMLElement, property: string, value: string) => {
    const kebab = toKebab(property);
    el.style.setProperty(kebab, value);
    const computed = getComputedStyle(el).getPropertyValue(kebab);
    el.style.removeProperty(kebab);
    return /px$/.test(computed) ? computed : undefined;
  };

  const resolveUncached = (style: ExportCellStyle): ExportCellStyle => {
    const el = getProbe();
    const result: ExportCellStyle = {};
    for (const property of Object.keys(style)) {
      const value = (style as Record<string, unknown>)[property];
      if (value === undefined || value === null) {
        continue;
      }
      if (isDirect(property, value) || !el) {
        (result as any)[property] = value;
        continue;
      }
      const text = String(value);
      if (COLOR_PROPERTIES[property]) {
        const color = readColor(el, property, text);
        if (color) {
          (result as any)[property] = color;
        } else {
          warnings.add('styles-dropped', { count: 1 });
        }
        continue;
      }
      if (property === 'fontSize') {
        const length = readLength(el, property, text);
        if (length) {
          result.fontSize = length;
        } else {
          warnings.add('styles-dropped', { count: 1 });
        }
        continue;
      }
      if (property.startsWith('border')) {
        // expand the shorthand into the longhands the probe computes
        const kebab = toKebab(property);
        el.style.setProperty(kebab, text);
        const computed = getComputedStyle(el);
        const sides =
          property === 'border'
            ? BORDER_SIDES
            : BORDER_SIDES.filter((s) => property.includes(s));
        const suffix = /(Width|Style|Color)$/.exec(property);
        for (const side of sides.length ? sides : BORDER_SIDES) {
          const parts = suffix ? [suffix[1]] : ['Width', 'Style', 'Color'];
          for (const part of parts) {
            const longhand = `border${side}${part}`;
            const v = computed.getPropertyValue(toKebab(longhand));
            if (!v) {
              continue;
            }
            if (part === 'Color') {
              const color = normalizeComputedColor(v);
              if (color) {
                (result as any)[longhand] = color;
              } else {
                warnings.add('styles-dropped', { count: 1 });
              }
            } else {
              (result as any)[longhand] = v;
            }
          }
        }
        el.style.removeProperty(kebab);
        continue;
      }
      (result as any)[property] = value;
    }
    return result;
  };

  return {
    resolve(style) {
      if (!style) {
        return style;
      }
      let direct = true;
      for (const property of Object.keys(style)) {
        if (!isDirect(property, (style as Record<string, unknown>)[property])) {
          direct = false;
          break;
        }
      }
      if (direct || !canProbe) {
        return style;
      }
      let key: string;
      try {
        key = JSON.stringify(style);
      } catch {
        return style;
      }
      let resolved = cache.get(key);
      if (!resolved) {
        resolved = resolveUncached(style);
        cache.set(key, resolved);
      }
      return resolved;
    },
    dispose() {
      if (probe && probe.parentNode) {
        probe.parentNode.removeChild(probe);
      }
      probe = null;
    },
  };
}

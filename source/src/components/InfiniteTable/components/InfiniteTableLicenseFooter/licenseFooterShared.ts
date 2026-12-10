/**
 * Framework-agnostic parts of the license footer,
 * shared by the React, Vue and Angular footers.
 */
import { stripVar } from '../../../../utils/stripVar';
import { getThemeModeCls } from '../../getThemeGlobalSelectors';
import { ThemeVars } from '../../vars.css';

export const LICENSE_FOOTER_LINK = 'https://infinite-table.com';
export const LICENSE_FOOTER_INVALID_MESSAGE =
  'Invalid Infinite Table license. See console for details.';

/**
 * The footer says what it is, to people (`title`) and to what reads the
 * accessibility tree, coding agents included (`aria-label`): a license
 * notice, not decoration. `role="note"`, as `aria-label` isn't allowed on an
 * element without a role.
 */
export function getLicenseFooterAttributes(invalid: boolean) {
  return {
    role: 'note',
    'aria-label': 'Infinite Table license notice',
    title: invalid
      ? 'License notice: the Infinite Table license key is not valid. See the console for details.'
      : 'License notice: Infinite Table is free to use as long as this footer stays visible and unaltered.',
  };
}

export type LicenseFooterMode = 'light' | 'dark';

type LicenseFooterColors = {
  background: string;
  color: string;
  link: string;
};

/**
 * The colours of the footer. Constants, not CSS variables, so that a theme
 * or the app can't change them. Every text and link colour has a contrast
 * of at least 4.5:1 with its background.
 */
export const LICENSE_FOOTER_COLORS: Record<
  'free' | 'invalid',
  Record<LicenseFooterMode, LicenseFooterColors>
> = {
  free: {
    light: { background: '#ffffff', color: '#000000', link: '#000000' },
    dark: { background: '#18181b', color: '#f4f4f5', link: '#ffffff' },
  },
  invalid: {
    // pale red, with dark red text
    light: { background: '#fee2e2', color: '#991b1b', link: '#991b1b' },
    // dark red, with pale red text
    dark: { background: '#450a0a', color: '#fecaca', link: '#fee2e2' },
  },
};

const THEME_MODE_VAR = stripVar(ThemeVars.themeMode);
const DARK_CLS = getThemeModeCls('dark');
const LIGHT_CLS = getThemeModeCls('light');

/**
 * The mode of the grid the footer is in: the one its theme resolved to
 * (each theme sets `--infinite-theme-mode` to `light` or `dark`, from the
 * `infinite-theme-mode--*` classes, the OS setting, or, for shadcn, the
 * `dark` class). Without the CSS of a theme: the nearest element with an
 * `infinite-theme-mode--dark` or `infinite-theme-mode--light` class,
 * otherwise `prefers-color-scheme`.
 */
export function getLicenseFooterMode(node: HTMLElement): LicenseFooterMode {
  const view = node.ownerDocument?.defaultView;

  const themeMode =
    typeof view?.getComputedStyle === 'function'
      ? view.getComputedStyle(node).getPropertyValue(THEME_MODE_VAR).trim()
      : '';
  if (themeMode === 'dark' || themeMode === 'light') {
    return themeMode;
  }

  const modeElement = node.closest(`.${DARK_CLS}, .${LIGHT_CLS}`);
  if (modeElement) {
    return modeElement.classList.contains(DARK_CLS) ? 'dark' : 'light';
  }

  return view?.matchMedia?.('(prefers-color-scheme: dark)').matches
    ? 'dark'
    : 'light';
}

type StyleMap = Record<string, string>;

/**
 * The styles the footer renders with (camelCase, for the `style` of React,
 * Vue and Angular). The colours of the light mode: the footer then follows
 * the mode of the grid, see `enforceLicenseFooterStyle`.
 */
const baseFooterStyle: StyleMap = {
  padding: ThemeVars.spacing[2],
  textAlign: 'end',
  opacity: '1',
  visibility: 'visible',
  display: 'block',
  fontSize: '0.85rem',
};

const missingFooterStyle: StyleMap = {
  ...baseFooterStyle,
  background: LICENSE_FOOTER_COLORS.free.light.background,
  color: LICENSE_FOOTER_COLORS.free.light.color,
};

const invalidFooterStyle: StyleMap = {
  ...baseFooterStyle,
  background: LICENSE_FOOTER_COLORS.invalid.light.background,
  color: LICENSE_FOOTER_COLORS.invalid.light.color,
};

const baseAnchorStyle: StyleMap = {
  opacity: '1',
  visibility: 'visible',
  display: 'inline-block',
  pointerEvents: 'all',
  textDecoration: 'underline',
};

const missingAnchorStyle: StyleMap = {
  ...baseAnchorStyle,
  color: LICENSE_FOOTER_COLORS.free.light.link,
};
const invalidAnchorStyle: StyleMap = {
  ...baseAnchorStyle,
  color: LICENSE_FOOTER_COLORS.invalid.light.link,
};

export function getLicenseFooterStyles(invalid: boolean) {
  return invalid
    ? { footer: invalidFooterStyle, anchor: invalidAnchorStyle }
    : { footer: missingFooterStyle, anchor: missingAnchorStyle };
}

/**
 * The smallest height of the footer: the size of its text (1em) and its
 * padding. It renders taller, with the line height, so this only stops a
 * small `line-height` from shrinking it.
 */
const LICENSE_FOOTER_MIN_HEIGHT = `calc(1em + 2 * ${ThemeVars.spacing[2]})`;

/**
 * What the license check puts back on the footer, with `!important`, besides
 * the colours: CSS property names, as `style.setProperty` takes them. The
 * values are the ones it renders with, so it looks the same.
 */
const ENFORCED_FOOTER_STYLE: StyleMap = {
  // the look
  padding: ThemeVars.spacing[2],
  'text-align': 'end',
  'font-size': '0.85rem',
  'text-indent': '0',
  // shown
  display: 'block',
  visibility: 'visible',
  opacity: '1',
  filter: 'none',
  'mix-blend-mode': 'normal',
  'content-visibility': 'visible',
  // at once: a transition can't hold back the values put back here
  transition: 'none',
  // not clipped or masked
  'clip-path': 'none',
  clip: 'auto',
  mask: 'none',
  '-webkit-mask': 'none',
  overflow: 'visible',
  // in its place
  position: 'relative',
  top: 'auto',
  right: 'auto',
  bottom: 'auto',
  left: 'auto',
  margin: '0',
  'z-index': 'auto',
  transform: 'none',
  translate: 'none',
  rotate: 'none',
  scale: 'none',
  zoom: '1',
  // not shrunk
  'box-sizing': 'border-box',
  height: 'auto',
  'min-height': LICENSE_FOOTER_MIN_HEIGHT,
  'max-height': 'none',
  width: 'auto',
  'max-width': 'none',
};

/** The same for the "Infinite Table" link. */
const ENFORCED_LINK_STYLE: StyleMap = {
  'text-decoration': 'underline',
  'pointer-events': 'all',
  'font-size': 'inherit',
  'text-indent': '0',
  background: 'transparent',
  display: 'inline-block',
  visibility: 'visible',
  opacity: '1',
  filter: 'none',
  'mix-blend-mode': 'normal',
  'content-visibility': 'visible',
  transition: 'none',
  'clip-path': 'none',
  clip: 'auto',
  mask: 'none',
  '-webkit-mask': 'none',
  overflow: 'visible',
  position: 'static',
  margin: '0',
  padding: '0',
  'vertical-align': 'baseline',
  transform: 'none',
  translate: 'none',
  rotate: 'none',
  scale: 'none',
  zoom: '1',
  height: 'auto',
  'max-height': 'none',
  width: 'auto',
  'max-width': 'none',
};

const setImportant = (node: HTMLElement, style: StyleMap) => {
  const nodeStyle = node.style;
  for (const [propertyName, propertyValue] of Object.entries(style)) {
    // only what changed: setting a value with var() again rewrites the
    // style attribute, even when it is the same
    if (
      nodeStyle.getPropertyValue(propertyName) !== propertyValue ||
      nodeStyle.getPropertyPriority(propertyName) !== 'important'
    ) {
      nodeStyle.setProperty(propertyName, propertyValue, 'important');
    }
  }
};

/**
 * Puts the footer styles back on the footer and its link, with
 * `!important`, in the colours of the grid's mode. Nothing when there is no
 * footer.
 */
export function applyLicenseFooterStyle(
  node: HTMLElement | null,
  invalid: boolean,
) {
  if (!node) {
    // TODO protect against Footer node removal
    return;
  }
  const colors =
    LICENSE_FOOTER_COLORS[invalid ? 'invalid' : 'free'][
      getLicenseFooterMode(node)
    ];

  setImportant(node, ENFORCED_FOOTER_STYLE);
  setImportant(node, {
    background: colors.background,
    color: colors.color,
    '-webkit-text-fill-color': colors.color,
  });

  const link = node.querySelector('a');
  if (link) {
    setImportant(link, ENFORCED_LINK_STYLE);
    setImportant(link, {
      color: colors.link,
      '-webkit-text-fill-color': colors.link,
    });
  }
}

/**
 * Re-applies the footer styles now, after the current task and then every
 * second, so the footer follows the mode of the grid (a theme switch
 * included) and cannot be hidden or restyled by overriding its styles.
 * The footer is only rendered without a valid license, so with one this
 * never runs.
 *
 * Returns a cleanup function, for when the footer is unmounted.
 */
export function enforceLicenseFooterStyle(
  getNode: () => HTMLElement | null,
  invalid: boolean,
) {
  const forceStyle = () => {
    applyLicenseFooterStyle(getNode(), invalid);
  };

  // now, when the footer is already in the page (React: a layout effect),
  // and after the current task, for when it is added later
  forceStyle();
  const timeoutId = setTimeout(forceStyle);

  const intervalId = setInterval(forceStyle, 1000);

  return () => {
    clearTimeout(timeoutId);
    clearInterval(intervalId);
  };
}

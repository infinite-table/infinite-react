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
 * Probe the effective light/dark color-scheme under `node` using CSS
 * `light-dark()`. Returns `null` when the environment does not support
 * `light-dark()` (older browsers, jsdom).
 */
function probeColorSchemeMode(node: HTMLElement): LicenseFooterMode | null {
  const doc = node.ownerDocument;
  const view = doc?.defaultView;
  const css = view?.CSS ?? (typeof CSS !== 'undefined' ? CSS : undefined);
  if (
    !doc ||
    typeof view?.getComputedStyle !== 'function' ||
    typeof css?.supports !== 'function' ||
    !css.supports('color', 'light-dark(white, black)')
  ) {
    return null;
  }

  const probe = doc.createElement('span');
  probe.style.display = 'none';
  probe.style.color = 'light-dark(rgb(255, 255, 255), rgb(0, 0, 0))';
  node.appendChild(probe);
  try {
    const resolved = view.getComputedStyle(probe).color;
    if (resolved === 'rgb(0, 0, 0)') {
      return 'dark';
    }
    if (resolved === 'rgb(255, 255, 255)') {
      return 'light';
    }
    return null;
  } finally {
    probe.remove();
  }
}

/**
 * The mode of the grid the footer is in: the one its theme resolved to
 * (explicit themes set `--infinite-theme-mode` to `light` or `dark`; adaptive
 * `light-dark()` themes set it to `auto` and resolve against `color-scheme`,
 * following the OS setting, host `color-scheme`, or common host selectors).
 * Without the CSS of a theme: the nearest element with an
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

  if (themeMode === 'auto') {
    const probed = probeColorSchemeMode(node);
    if (probed) {
      return probed;
    }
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
 * 0.85rem, as before, but not below 8px: `html { font-size: 1px }` would
 * otherwise shrink the footer to nothing, and leave a grid in px as it is
 */
const FOOTER_FONT_SIZE = 'max(0.85rem, 8px)';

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
  fontSize: FOOTER_FONT_SIZE,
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
 * What the license check puts back on the footer, with `!important`, besides
 * the colours: CSS property names, as `style.setProperty` takes them. The
 * values are the ones it renders with, so it looks the same. A value already
 * in place isn't set again, nor is a property the browser doesn't support:
 * see `setImportant`.
 */
const ENFORCED_FOOTER_STYLE: StyleMap = {
  // the look
  padding: ThemeVars.spacing[2],
  'text-align': 'end',
  'font-size': FOOTER_FONT_SIZE,
  'text-indent': '0px',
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
  margin: '0px',
  'z-index': 'auto',
  transform: 'none',
  translate: 'none',
  rotate: 'none',
  scale: 'none',
  zoom: '1',
  // not shrunk. `min-height: auto`, as it renders: in the flex column of the
  // grid it keeps the footer as tall as its content. A larger minimum would
  // make it taller in an app with a `line-height` below 1
  'box-sizing': 'border-box',
  height: 'auto',
  'min-height': 'auto',
  'max-height': 'none',
  width: 'auto',
  'max-width': 'none',
  // the text: not squeezed or spread out, shrunk, stroked, shadowed, or
  // replaced (`content` replaces what an element shows, not only in
  // ::before and ::after). As it renders without an app style setting them
  'letter-spacing': 'normal',
  'word-spacing': 'normal',
  'font-size-adjust': 'none',
  '-webkit-text-stroke-width': '0px',
  'text-shadow': 'none',
  content: 'normal',
  // not shown as dots, written backwards or top to bottom. `unicode-bidi`
  // as a div renders: `bidi-override` reverses the letters. `direction`
  // stays the app's, so the footer keeps the side of a right-to-left page
  '-webkit-text-security': 'none',
  'unicode-bidi': 'isolate',
  'writing-mode': 'horizontal-tb',
  // nothing painted over the text: a line through it, a shadow or a border
  // image that fills the footer in the colour of the text, a mask
  'text-decoration-line': 'none',
  'box-shadow': 'none',
  'border-image-source': 'none',
  '-webkit-mask-box-image-source': 'none',
  // not cut to a box that leaves the text out (size containment, as
  // `container-type: size` also gives), or cut into columns
  contain: 'none',
  'container-type': 'normal',
  'column-count': 'auto',
  'column-width': 'auto',
  // no outline, which is drawn over the content: the footer can't be focused
  'outline-style': 'none',
};

/** The same for the "Infinite Table" link. */
const ENFORCED_LINK_STYLE: StyleMap = {
  'text-decoration': 'underline',
  'pointer-events': 'all',
  'font-size': 'inherit',
  'text-indent': '0px',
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
  margin: '0px',
  padding: '0px',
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
  'letter-spacing': 'normal',
  'word-spacing': 'normal',
  'font-size-adjust': 'none',
  '-webkit-text-stroke-width': '0px',
  'text-shadow': 'none',
  content: 'normal',
  '-webkit-text-security': 'none',
  'unicode-bidi': 'normal',
  'writing-mode': 'horizontal-tb',
  'border-image-source': 'none',
  '-webkit-mask-box-image-source': 'none',
  // a mirror image of the link, next to it, over "Powered by". `initial`
  // (none): Chromium doesn't take `none` here. Firefox doesn't have it
  '-webkit-box-reflect': 'initial',
  contain: 'none',
  'container-type': 'normal',
  'column-count': 'auto',
  'column-width': 'auto',
  // the outline and the box shadow: see `applyLicenseFooterStyle`
};

/**
 * What the link has while it doesn't have the focus: an outline or a box
 * shadow would be drawn over the text around it (or over its own text, as
 * an inset shadow). With the focus, they are the app's or the browser's, as
 * they show the keyboard focus.
 */
const LINK_STYLE_WITHOUT_FOCUS: StyleMap = {
  'outline-style': 'none',
  'box-shadow': 'none',
};

const readBacks = new Map<string, string>();

/**
 * A value as this browser reads it back once set: `#rrggbb` as
 * `rgb(r, g, b)`, a shorthand as the browser writes it (WebKit reads
 * `background: transparent` back as `none`). Empty when the browser doesn't
 * support the property, or the value (Firefox: `-webkit-box-reflect`,
 * `-webkit-mask-box-image-source`). Worked out once for each property and
 * value, on an element that isn't in the page.
 */
const readBack = (node: HTMLElement, propertyName: string, value: string) => {
  const key = `${propertyName}:${value}`;
  let result = readBacks.get(key);
  if (result === undefined) {
    const style = node.ownerDocument.createElement('div').style;
    style.setProperty(propertyName, value, 'important');
    result = style.getPropertyValue(propertyName);
    readBacks.set(key, result);
  }
  return result;
};

const setImportant = (node: HTMLElement, style: StyleMap) => {
  const nodeStyle = node.style;
  for (const [propertyName, propertyValue] of Object.entries(style)) {
    const value = readBack(node, propertyName, propertyValue);
    // only what changed: setting a value again can rewrite the style
    // attribute (with var(), even when it is the same), each second. Not
    // what the browser doesn't support: setting it does nothing, and it
    // would be set again on every check
    if (
      value &&
      (nodeStyle.getPropertyValue(propertyName) !== value ||
        nodeStyle.getPropertyPriority(propertyName) !== 'important')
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
    return;
  }
  const colors =
    LICENSE_FOOTER_COLORS[invalid ? 'invalid' : 'free'][
      getLicenseFooterMode(node)
    ];

  setImportant(node, ENFORCED_FOOTER_STYLE);
  setImportant(node, {
    background: colors.background,
    // the longhand too: after a change of `background-color`, an engine can
    // read the shorthand back as it was (jsdom does)
    'background-color': colors.background,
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
    if (link.matches(':focus')) {
      // the focus ring, as the app or the browser draws it
      for (const propertyName of Object.keys(LINK_STYLE_WITHOUT_FOCUS)) {
        if (link.style.getPropertyValue(propertyName)) {
          link.style.removeProperty(propertyName);
        }
      }
    } else {
      setImportant(link, LINK_STYLE_WITHOUT_FOCUS);
    }
  }
}

/** See `enforceLicenseFooterStyle` */
const MAX_PUT_BACK_AT_ONCE = 10;

/**
 * Re-applies the footer styles now, after the current task and then every
 * second, so the footer follows the mode of the grid (a theme switch
 * included) and cannot be hidden or restyled by overriding its styles.
 *
 * It also keeps the footer in its place: when the footer is taken out of the
 * element it was in (out of the page, or moved elsewhere) while that element
 * is still in the page, the same element is put back where it was, at once
 * (a MutationObserver on that element) and on each check. The same element,
 * so React, Vue and Angular still own it. They never move it to another
 * element: when the grid goes away or is moved, the element the footer is in
 * goes with it. When that element is out of the page, nothing is put back.
 *
 * The footer is only rendered without a valid license, so with one this
 * never runs. Returns the function that stops it: each footer calls it
 * before its framework removes the footer (a valid key, an unmount).
 */
export function enforceLicenseFooterStyle(
  getNode: () => HTMLElement | null,
  invalid: boolean,
) {
  let stopped = false;
  // the footer this keeps in its place: the element it is in, and the node
  // after it
  let footer: HTMLElement | null = null;
  let parent: Node | null = null;
  let nextSibling: Node | null = null;
  let observer: MutationObserver | null = null;
  // put back at once in the current task. Capped: an app that takes the
  // footer out again each time it is back (with a MutationObserver of its
  // own) would otherwise take turns with this one in the microtasks of one
  // task, without end, and the page would hang. Counted from 0 again after
  // that task; the checks every second still put it back
  let putBackAtOnce = 0;
  let countTimeoutId: ReturnType<typeof setTimeout> | undefined;

  // the link gets or loses the focus: its focus ring is shown or taken off
  // at once (see `applyLicenseFooterStyle`)
  const onFocusChange = () => {
    applyLicenseFooterStyle(keepInPage(false), invalid);
  };

  const watch = (node: HTMLElement | null) => {
    observer?.disconnect();
    observer = null;
    footer?.removeEventListener('focusin', onFocusChange);
    footer?.removeEventListener('focusout', onFocusChange);
    footer = node;
    parent = node ? node.parentNode : null;
    nextSibling = node ? node.nextSibling : null;
    node?.addEventListener('focusin', onFocusChange);
    node?.addEventListener('focusout', onFocusChange);
    if (parent && typeof MutationObserver === 'function') {
      observer = new MutationObserver(() => keepInPage(true));
      observer.observe(parent, { childList: true });
    }
  };

  /**
   * The footer, in its place: put back when it was taken out. Null when
   * there is no footer, or it is out of the page and can't be put back.
   */
  function keepInPage(atOnce: boolean): HTMLElement | null {
    const node = getNode();
    if (stopped || !node) {
      return null;
    }
    if (node !== footer) {
      // where it is, once it is in the page
      if (!node.isConnected) {
        return null;
      }
      watch(node);
    } else if (node.parentNode !== parent) {
      // taken out of its element, which runs after the task that did it: a
      // framework that moves it within its element is done by then
      if (!parent || !parent.isConnected) {
        return null;
      }
      if (atOnce) {
        if (putBackAtOnce === 0) {
          countTimeoutId = setTimeout(() => {
            putBackAtOnce = 0;
          });
        }
        if (++putBackAtOnce > MAX_PUT_BACK_AT_ONCE) {
          return null;
        }
      }
      parent.insertBefore(
        node,
        nextSibling && nextSibling.parentNode === parent ? nextSibling : null,
      );
    }
    if (!node.isConnected) {
      // in its element, which is out of the page
      return null;
    }
    nextSibling = node.nextSibling;
    return node;
  }

  const forceStyle = () => {
    applyLicenseFooterStyle(keepInPage(false), invalid);
  };

  // now, when the footer is already in the page (React: a layout effect),
  // and after the current task, for when it is added later
  forceStyle();
  const timeoutId = setTimeout(forceStyle);

  const intervalId = setInterval(forceStyle, 1000);

  return () => {
    stopped = true;
    clearTimeout(timeoutId);
    clearTimeout(countTimeoutId);
    clearInterval(intervalId);
    // also drops the changes it has not reported yet
    watch(null);
  };
}

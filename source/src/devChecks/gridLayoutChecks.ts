import { isThemeCSSLoaded } from '../components/InfiniteTable/shared';
import { DEV_HINTS } from './devHints';
import { devWarning } from './devWarning';

type Ref = { current: HTMLElement | null };

/**
 * When the layout is checked, in ms after the one before. The later ones are
 * for grids that can't be judged yet: in a tab that isn't open, with no data.
 */
const DELAYS = [1000, 2000, 4000, 8000, 16000, 32000];

/** the `--infinite-min-height` of the default theme */
const DEFAULT_MIN_HEIGHT = 100;

/**
 * Checks the elements of a grid that has just been mounted, and returns a
 * function that stops the checks:
 * - CSS001: the CSS file isn't loaded;
 * - LAYOUT001: the grid has no height.
 */
export function startGridLayoutChecks(refs: {
  root: Ref;
  scroller: Ref;
  debugId: string | undefined;
}): VoidFunction {
  const { debugId } = refs;
  // jsdom and the like have no layout: every size is 0
  if (
    typeof document === 'undefined' ||
    !document.documentElement.clientWidth
  ) {
    return () => {};
  }

  // Right away: the grid needs its CSS to know which rows are in view, and
  // renders all of them without it. With thousands of rows that blocks the
  // page, so a later message would come too late to be of use.
  if (!isThemeCSSLoaded() && !areStylesheetsLoading()) {
    warnAboutCss(refs.root.current, debugId);
    return () => {};
  }

  let timeoutId: ReturnType<typeof setTimeout>;
  const schedule = (attempt: number) => {
    if (attempt >= DELAYS.length) {
      return;
    }
    timeoutId = setTimeout(() => {
      const root = refs.root.current;
      const scroller = refs.scroller.current;
      if (!root || !scroller) {
        return;
      }
      if (!isThemeCSSLoaded()) {
        warnAboutCss(root, debugId);
        return;
      }
      const height = judgeHeight(root, scroller);
      if (height === 'missing') {
        warnAboutHeight(root, debugId);
      } else if (height === 'unknown') {
        schedule(attempt + 1);
      }
    }, DELAYS[attempt]);
  };
  schedule(0);

  return () => clearTimeout(timeoutId);
}

function areStylesheetsLoading() {
  return Array.from(
    document.querySelectorAll<HTMLLinkElement>('link[rel~="stylesheet"]'),
  ).some((link) => !link.sheet && !link.disabled);
}

/**
 * A grid with no height isn't 0px tall: its minimum height keeps it at 100px,
 * which is the header and about one row.
 */
function judgeHeight(
  root: HTMLElement,
  scroller: HTMLElement,
): 'ok' | 'missing' | 'unknown' {
  // not in the page, or hidden with display: none
  if (!root.isConnected || !root.getClientRects().length || !root.offsetWidth) {
    return 'unknown';
  }
  const minHeight = parseFloat(getComputedStyle(root).minHeight) || 0;
  const atMinHeight =
    root.offsetHeight <= Math.ceil(minHeight) &&
    // a larger one was set on purpose, and is a way to size the grid
    minHeight <= DEFAULT_MIN_HEIGHT;

  if (scroller.clientHeight && !atMinHeight) {
    return 'ok';
  }
  if (
    // no rows yet, or they all fit
    scroller.scrollHeight <= scroller.clientHeight ||
    isInCollapsedElement(root)
  ) {
    return 'unknown';
  }
  return hasHeightInPixels(root) ? 'ok' : 'missing';
}

/** in a closed accordion or a panel made small: a size that can change */
function isInCollapsedElement(root: HTMLElement) {
  for (
    let parent = root.parentElement;
    parent && parent !== document.body;
    parent = parent.parentElement
  ) {
    if (
      parent.clientHeight < root.offsetHeight &&
      getComputedStyle(parent).overflowY !== 'visible' &&
      getComputedStyle(parent).display !== 'contents'
    ) {
      return true;
    }
  }
  return false;
}

/**
 * A grid that was made this small on purpose. Firefox has no computedStyleMap,
 * so there it has to be an inline style.
 */
function hasHeightInPixels(root: HTMLElement) {
  const { computedStyleMap } = root as {
    computedStyleMap?: () => { get(name: string): unknown };
  };
  const height =
    root.style.height || computedStyleMap?.call(root).get('height');
  return /^[1-9][\d.]*px$/.test(`${height}`);
}

function warnAboutCss(root: HTMLElement | null, debugId?: string) {
  devWarning({
    code: 'CSS001',
    message: `the CSS file of the grid isn't loaded. Without it the grid has no layout and renders every row, which can block the page.
${DEV_HINTS.loadCss}`,
    // it is loaded for all the grids of the page, or for none
    about: 'page',
    details: root ? [root] : [],
    debugId,
  });
}

function warnAboutHeight(root: HTMLElement, debugId?: string) {
  devWarning({
    code: 'LAYOUT001',
    message: `the grid has no height: it is only ${root.offsetHeight}px tall, and most of its rows don't fit.
Give it a height, for example:

  ${DEV_HINTS.setHeight}

With "height: 100%" or "flex: 1", the element around the grid needs a height too.`,
    about: root,
    details: [root],
    debugId,
  });
}

/**
 * @jest-environment jsdom
 */
import {
  applyLicenseFooterStyle,
  enforceLicenseFooterStyle,
  getLicenseFooterMode,
  LICENSE_FOOTER_COLORS,
} from './licenseFooterShared';

/** what jsdom gives for `--infinite-theme-mode`: nothing, unless set here */
let themeModeVar = '';

const realGetComputedStyle = window.getComputedStyle;

beforeEach(() => {
  themeModeVar = '';
  document.body.innerHTML = '';

  jest
    .spyOn(window, 'getComputedStyle')
    .mockImplementation((element: Element) => {
      const style = realGetComputedStyle(element);
      return {
        ...style,
        getPropertyValue: (name: string) =>
          name === '--infinite-theme-mode'
            ? themeModeVar
            : style.getPropertyValue(name),
      } as CSSStyleDeclaration;
    });
});

afterEach(() => {
  jest.restoreAllMocks();
  // jsdom has no matchMedia: only the tests that set it have one
  delete (window as any).matchMedia;
});

function setPrefersDark(dark: boolean) {
  (window as any).matchMedia = (query: string) => ({
    matches: query === '(prefers-color-scheme: dark)' && dark,
    media: query,
  });
}

/** <div class="..."><div class="..."><footer><a /></footer></div></div> */
function renderFooter(classNames: string[] = []) {
  let parent: HTMLElement = document.body;
  for (const className of classNames) {
    const div = document.createElement('div');
    div.className = className;
    parent.appendChild(div);
    parent = div;
  }
  const footer = document.createElement('div');
  footer.className = 'Infinite-Footer';
  footer.append('Powered by ');
  const link = document.createElement('a');
  link.textContent = 'Infinite Table';
  footer.appendChild(link);
  parent.appendChild(footer);
  return { footer, link };
}

describe('the mode of the license footer', () => {
  it('is the mode the theme of the grid resolved to', () => {
    // a dark class around it, but the theme says light (shadcn without
    // its `dark` class, for example)
    const { footer } = renderFooter(['infinite-theme-mode--dark']);
    themeModeVar = ' light';
    expect(getLicenseFooterMode(footer)).toBe('light');

    themeModeVar = 'dark';
    expect(getLicenseFooterMode(footer)).toBe('dark');
  });

  it('without the CSS of a theme, is the class of the nearest element with one', () => {
    setPrefersDark(true);

    expect(
      getLicenseFooterMode(renderFooter(['infinite-theme-mode--light']).footer),
    ).toBe('light');

    expect(
      getLicenseFooterMode(
        renderFooter([
          'infinite-theme-mode--light',
          'infinite-theme-mode--dark',
        ]).footer,
      ),
    ).toBe('dark');

    expect(
      getLicenseFooterMode(
        renderFooter([
          'infinite-theme-mode--dark',
          'infinite-theme-mode--light',
        ]).footer,
      ),
    ).toBe('light');

    // on the footer itself
    const { footer } = renderFooter();
    footer.classList.add('infinite-theme-mode--dark');
    expect(getLicenseFooterMode(footer)).toBe('dark');
  });

  it('without a theme or a class, follows prefers-color-scheme', () => {
    const { footer } = renderFooter(['some-app-class']);

    expect(getLicenseFooterMode(footer)).toBe('light');

    setPrefersDark(true);
    expect(getLicenseFooterMode(footer)).toBe('dark');

    setPrefersDark(false);
    expect(getLicenseFooterMode(footer)).toBe('light');
  });

  it('in adaptive mode (auto), probes light-dark() when supported', () => {
    const { footer } = renderFooter();
    themeModeVar = 'auto';
    let probedColor = 'rgb(0, 0, 0)';

    const originalCSS = (window as any).CSS;
    (window as any).CSS = {
      supports: (prop: string, value: string) =>
        prop === 'color' && value === 'light-dark(white, black)',
    };
    jest
      .spyOn(window, 'getComputedStyle')
      .mockImplementation((element: Element) => {
        const style = realGetComputedStyle(element);
        return {
          ...style,
          color: element.tagName === 'SPAN' ? probedColor : style.color,
          getPropertyValue: (name: string) =>
            name === '--infinite-theme-mode'
              ? themeModeVar
              : style.getPropertyValue(name),
        } as CSSStyleDeclaration;
      });

    try {
      expect(getLicenseFooterMode(footer)).toBe('dark');

      probedColor = 'rgb(255, 255, 255)';
      expect(getLicenseFooterMode(footer)).toBe('light');

      // probe element is cleaned up
      expect(footer.querySelector('span')).toBeNull();
    } finally {
      if (originalCSS === undefined) {
        delete (window as any).CSS;
      } else {
        (window as any).CSS = originalCSS;
      }
    }
  });
});

describe('the styles of the license footer', () => {
  const footerColors = (footer: HTMLElement) => ({
    background: footer.style.getPropertyValue('background-color'),
    color: footer.style.getPropertyValue('color'),
    link: footer.querySelector('a')!.style.getPropertyValue('color'),
  });

  // jsdom keeps the colours as rgb()
  const rgb = (hex: string) => {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return `rgb(${r}, ${g}, ${b})`;
  };
  const expected = (colors: {
    background: string;
    color: string;
    link: string;
  }) => ({
    background: rgb(colors.background),
    color: rgb(colors.color),
    link: rgb(colors.link),
  });

  it('has the colours of the mode, free and invalid', () => {
    const { footer } = renderFooter();

    for (const mode of ['light', 'dark'] as const) {
      themeModeVar = mode;

      applyLicenseFooterStyle(footer, false);
      expect(footerColors(footer)).toEqual(
        expected(LICENSE_FOOTER_COLORS.free[mode]),
      );

      applyLicenseFooterStyle(footer, true);
      expect(footerColors(footer)).toEqual(
        expected(LICENSE_FOOTER_COLORS.invalid[mode]),
      );
    }
  });

  it('puts the styles back with !important', () => {
    const { footer, link } = renderFooter();
    themeModeVar = 'dark';

    footer.style.setProperty('display', 'none', 'important');
    footer.style.setProperty('position', 'absolute', 'important');
    footer.style.setProperty('height', '0px', 'important');
    footer.style.setProperty('background-color', 'red', 'important');
    // the same value, without !important
    footer.style.setProperty('opacity', '1');
    link.style.setProperty('visibility', 'hidden', 'important');
    link.style.setProperty('opacity', '0', 'important');

    applyLicenseFooterStyle(footer, false);

    expect(footer.style.getPropertyPriority('opacity')).toBe('important');
    expect(footer.style.getPropertyValue('display')).toBe('block');
    expect(footer.style.getPropertyPriority('display')).toBe('important');
    expect(footer.style.getPropertyValue('position')).toBe('relative');
    expect(footer.style.getPropertyValue('height')).toBe('auto');
    expect(footer.style.getPropertyValue('background-color')).toBe(
      rgb(LICENSE_FOOTER_COLORS.free.dark.background),
    );
    // (jsdom keeps the priority on the shorthand)
    expect(footer.style.getPropertyPriority('background')).toBe('important');
    expect(link.style.getPropertyValue('visibility')).toBe('visible');
    expect(link.style.getPropertyValue('opacity')).toBe('1');
    expect(link.style.getPropertyPriority('opacity')).toBe('important');
  });

  it('keeps the text from being reversed, covered or cut', () => {
    const { footer, link } = renderFooter();

    footer.style.setProperty('unicode-bidi', 'bidi-override', 'important');
    footer.style.setProperty('text-decoration-line', 'line-through');
    footer.style.setProperty('box-shadow', 'inset 0 0 0 100px black');
    footer.style.setProperty('contain', 'size paint');
    link.style.setProperty('writing-mode', 'vertical-rl');
    link.style.setProperty('column-count', '100');

    applyLicenseFooterStyle(footer, false);

    const values = (node: HTMLElement, names: string[]) =>
      Object.fromEntries(
        names.map((name) => [name, node.style.getPropertyValue(name)]),
      );
    expect(
      values(footer, [
        'unicode-bidi',
        'text-decoration-line',
        'box-shadow',
        'contain',
        'writing-mode',
      ]),
    ).toEqual({
      'unicode-bidi': 'isolate',
      'text-decoration-line': 'none',
      'box-shadow': 'none',
      contain: 'none',
      'writing-mode': 'horizontal-tb',
    });
    expect(
      values(link, ['writing-mode', 'column-count', 'unicode-bidi']),
    ).toEqual({
      'writing-mode': 'horizontal-tb',
      'column-count': 'auto',
      'unicode-bidi': 'normal',
    });
  });

  /** what is set on the footer and its link from now on, as `name: value` */
  function recordSets(footer: HTMLElement) {
    const sets: string[] = [];
    const link = footer.querySelector('a')!;
    const { setProperty } = CSSStyleDeclaration.prototype;
    jest
      .spyOn(CSSStyleDeclaration.prototype, 'setProperty')
      .mockImplementation(function (
        this: CSSStyleDeclaration,
        name: string,
        value: string | null,
        priority?: string,
      ) {
        if (this === footer.style || this === link.style) {
          sets.push(`${name}: ${value}`);
        }
        return setProperty.call(this, name, value, priority);
      });
    return sets;
  }

  it('a check that finds them in place sets none of them again', () => {
    // also those the browser doesn't support, which read back as nothing:
    // jsdom has no `zoom` or `-webkit-box-reflect` (Firefox has no
    // `-webkit-box-reflect` either), and no `max()` in `font-size`
    const { footer } = renderFooter();
    const sets = recordSets(footer);

    for (const invalid of [false, true]) {
      for (const mode of ['light', 'dark'] as const) {
        themeModeVar = mode;
        // the colours of another mode or footer
        applyLicenseFooterStyle(footer, invalid);
        expect(sets.length).toBeGreaterThan(0);

        sets.length = 0;
        applyLicenseFooterStyle(footer, invalid);
        expect(sets).toEqual([]);
      }
    }
  });

  it('a check compares with the values as the browser reads them back', () => {
    // as WebKit does
    const { getPropertyValue } = CSSStyleDeclaration.prototype;
    jest
      .spyOn(CSSStyleDeclaration.prototype, 'getPropertyValue')
      .mockImplementation(function (this: CSSStyleDeclaration, name: string) {
        const value = getPropertyValue.call(this, name);
        return name === 'background' && value === 'transparent'
          ? 'none'
          : value;
      });
    // a new module: the values read back are kept for the page
    let apply: typeof applyLicenseFooterStyle = applyLicenseFooterStyle;
    jest.isolateModules(() => {
      apply = require('./licenseFooterShared').applyLicenseFooterStyle;
    });

    const { footer, link } = renderFooter();
    apply(footer, false);
    expect(link.style.getPropertyValue('background')).toBe('none');

    const sets = recordSets(footer);
    apply(footer, false);
    expect(sets).toEqual([]);
  });

  it('does nothing without a footer', () => {
    expect(() => applyLicenseFooterStyle(null, false)).not.toThrow();
  });
});

describe('the link of the license footer', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  const outlineAndShadow = (link: HTMLElement) => ({
    outline: link.style.getPropertyValue('outline-style'),
    shadow: link.style.getPropertyValue('box-shadow'),
  });

  it('has no outline or box shadow without the focus, and those of the app with it, at once', () => {
    const { footer, link } = renderFooter();
    link.href = 'https://infinite-table.com';
    const stop = enforceLicenseFooterStyle(() => footer, false);

    expect(outlineAndShadow(link)).toEqual({ outline: 'none', shadow: 'none' });

    // the focus events: no check runs in between
    link.focus();
    expect(document.activeElement).toBe(link);
    expect(outlineAndShadow(link)).toEqual({ outline: '', shadow: '' });

    // and on the next check, still with the focus
    jest.advanceTimersByTime(1000);
    expect(outlineAndShadow(link)).toEqual({ outline: '', shadow: '' });

    link.blur();
    expect(outlineAndShadow(link)).toEqual({ outline: 'none', shadow: 'none' });

    stop();
    // not followed any more
    link.focus();
    expect(outlineAndShadow(link)).toEqual({ outline: 'none', shadow: 'none' });
    link.blur();
  });
});

describe('enforceLicenseFooterStyle', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  it('applies the styles now, then every second, and stops on cleanup', () => {
    const { footer } = renderFooter();
    const background = () => footer.style.getPropertyValue('background-color');

    themeModeVar = 'light';
    const stop = enforceLicenseFooterStyle(() => footer, false);
    expect(background()).toBe('rgb(255, 255, 255)');

    // a theme switch is followed
    themeModeVar = 'dark';
    jest.advanceTimersByTime(1000);
    expect(background()).toBe('rgb(24, 24, 27)');

    // an override is undone
    footer.style.setProperty('background-color', 'red', 'important');
    jest.advanceTimersByTime(1000);
    expect(background()).toBe('rgb(24, 24, 27)');

    stop();
    footer.style.setProperty('background-color', 'red', 'important');
    jest.advanceTimersByTime(5000);
    expect(background()).toBe('red');
    expect(jest.getTimerCount()).toBe(0);
  });

  it('waits for the footer to be in the page', () => {
    let node: HTMLElement | null = null;
    const stop = enforceLicenseFooterStyle(() => node, true);

    node = renderFooter().footer;
    jest.advanceTimersByTime(0);
    expect(node.style.getPropertyValue('background-color')).toBe(
      'rgb(254, 226, 226)',
    );
    stop();
  });
});

describe('a license footer taken out of the page', () => {
  beforeEach(() => {
    jest.useFakeTimers();
  });
  afterEach(() => {
    jest.useRealTimers();
  });

  /**
   * Runs the microtasks, the MutationObserver callbacks among them. Not a
   * check: with fake timers, no timer runs here.
   */
  async function microtasks(count = 5) {
    for (let i = 0; i < count; i++) {
      await Promise.resolve();
    }
  }

  /** <div grid><div body /><footer /><div after /></div> */
  function renderGrid() {
    const grid = document.createElement('div');
    const body = document.createElement('div');
    const after = document.createElement('div');
    const footer = document.createElement('div');
    footer.className = 'Infinite-Footer';
    footer.append('Powered by ');
    footer.appendChild(document.createElement('a'));
    grid.append(body, footer, after);
    document.body.appendChild(grid);
    return { grid, body, footer, after };
  }

  const children = (node: Node) => Array.from(node.childNodes);

  it('is put back in its place at once, the same element', async () => {
    const { grid, body, footer, after } = renderGrid();
    const stop = enforceLicenseFooterStyle(() => footer, false);

    footer.remove();
    expect(footer.isConnected).toBe(false);

    await microtasks();
    expect(children(grid)).toEqual([body, footer, after]);
    expect(grid.children[1]).toBe(footer);

    // again
    footer.remove();
    await microtasks();
    expect(children(grid)).toEqual([body, footer, after]);

    stop();
  });

  it('is put back on the next check, without a MutationObserver', async () => {
    const { MutationObserver } = window;
    delete (window as any).MutationObserver;
    try {
      const { grid, body, footer, after } = renderGrid();
      const stop = enforceLicenseFooterStyle(() => footer, false);
      jest.advanceTimersByTime(0);

      footer.remove();
      await microtasks();
      expect(footer.isConnected).toBe(false);

      jest.advanceTimersByTime(1000);
      expect(children(grid)).toEqual([body, footer, after]);
      stop();
    } finally {
      window.MutationObserver = MutationObserver;
    }
  });

  it('goes at the end when the node after it is gone too', async () => {
    const { grid, body, footer, after } = renderGrid();
    const stop = enforceLicenseFooterStyle(() => footer, false);

    after.remove();
    footer.remove();
    await microtasks();
    expect(children(grid)).toEqual([body, footer]);

    stop();
  });

  it('is not put back while the element it was in is out of the page', async () => {
    const { grid, body, footer, after } = renderGrid();
    const stop = enforceLicenseFooterStyle(() => footer, false);

    // the grid is going away
    footer.remove();
    grid.remove();
    await microtasks();
    jest.advanceTimersByTime(2000);
    expect(footer.parentNode).toBe(null);
    expect(children(grid)).toEqual([body, after]);

    // back in the page: the next check puts the footer back
    document.body.appendChild(grid);
    jest.advanceTimersByTime(1000);
    expect(children(grid)).toEqual([body, footer, after]);

    stop();
  });

  it('is put back in its place at once when moved elsewhere in the page', async () => {
    const { grid, body, footer, after } = renderGrid();
    const stop = enforceLicenseFooterStyle(() => footer, false);

    document.head.appendChild(footer);
    expect(footer.isConnected).toBe(true);
    await microtasks();
    expect(children(grid)).toEqual([body, footer, after]);

    // into a hidden element of its own element
    const hidden = document.createElement('div');
    hidden.style.display = 'none';
    grid.appendChild(hidden);
    hidden.appendChild(footer);
    await microtasks();
    expect(children(grid)).toEqual([body, footer, after, hidden]);
    expect(children(hidden)).toEqual([]);

    stop();
  });

  it('is put back on the next check when moved elsewhere, without a MutationObserver', async () => {
    const { MutationObserver } = window;
    delete (window as any).MutationObserver;
    try {
      const { grid, body, footer, after } = renderGrid();
      const stop = enforceLicenseFooterStyle(() => footer, false);
      jest.advanceTimersByTime(0);

      document.body.appendChild(footer);
      jest.advanceTimersByTime(1000);
      expect(children(grid)).toEqual([body, footer, after]);
      stop();
    } finally {
      window.MutationObserver = MutationObserver;
    }
  });

  it('is put back at once each time it is taken out in another task', async () => {
    const { grid, body, footer, after } = renderGrid();
    const stop = enforceLicenseFooterStyle(() => footer, false);
    jest.advanceTimersByTime(0);

    // more times than are put back at once in one task, each in its own
    // task, all before the next check
    for (let i = 0; i < 25; i++) {
      footer.remove();
      await microtasks();
      expect(footer.isConnected).toBe(true);
      jest.advanceTimersByTime(10);
    }
    expect(children(grid)).toEqual([body, footer, after]);

    stop();
    expect(jest.getTimerCount()).toBe(0);
  });

  it('stays where a framework moves it within its element', async () => {
    const { grid, body, footer, after } = renderGrid();
    const stop = enforceLicenseFooterStyle(() => footer, false);

    // moved (out and in) in one task: in the page when the observer runs
    grid.insertBefore(footer, body);
    await microtasks();
    expect(children(grid)).toEqual([footer, body, after]);

    // and put back in its new place
    footer.remove();
    await microtasks();
    expect(children(grid)).toEqual([footer, body, after]);

    stop();
  });

  it('stays out when the check stops before the footer is taken out (React, Vue)', async () => {
    const observe = jest.spyOn(MutationObserver.prototype, 'observe');
    const disconnect = jest.spyOn(MutationObserver.prototype, 'disconnect');

    const { grid, body, footer, after } = renderGrid();
    const stop = enforceLicenseFooterStyle(() => footer, false);
    expect(observe).toHaveBeenCalledTimes(1);
    expect(observe.mock.calls[0][0]).toBe(grid);

    stop();
    expect(disconnect).toHaveBeenCalledTimes(1);
    expect(jest.getTimerCount()).toBe(0);

    footer.remove();
    await microtasks();
    jest.advanceTimersByTime(3000);
    expect(children(grid)).toEqual([body, after]);
  });

  it('stays out when the check stops in the task that took it out (Angular)', async () => {
    const { grid, body, footer, after } = renderGrid();
    const stop = enforceLicenseFooterStyle(() => footer, false);

    // the observer has a change to report, and is disconnected before it can
    footer.remove();
    stop();
    await microtasks();
    jest.advanceTimersByTime(3000);
    expect(children(grid)).toEqual([body, after]);
    expect(jest.getTimerCount()).toBe(0);
  });

  it("doesn't take turns without end with an app that takes it out again", async () => {
    const { grid, footer } = renderGrid();
    const stop = enforceLicenseFooterStyle(() => footer, false);

    let takenOut = 0;
    const appObserver = new MutationObserver(() => {
      if (footer.isConnected) {
        takenOut++;
        footer.remove();
      }
    });
    appObserver.observe(grid, { childList: true });

    footer.remove();
    await microtasks(100);
    // a few times at once, then no more until the next check
    const atOnce = takenOut;
    expect(atOnce).toBeGreaterThan(0);
    expect(atOnce).toBeLessThan(20);
    await microtasks(100);
    expect(takenOut).toBe(atOnce);
    expect(footer.isConnected).toBe(false);

    // the next check puts it back
    jest.advanceTimersByTime(1000);
    expect(footer.isConnected).toBe(true);

    appObserver.disconnect();
    stop();
  });
});

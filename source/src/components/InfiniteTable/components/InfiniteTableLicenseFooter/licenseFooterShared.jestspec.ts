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

  it('does nothing without a footer', () => {
    expect(() => applyLicenseFooterStyle(null, false)).not.toThrow();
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

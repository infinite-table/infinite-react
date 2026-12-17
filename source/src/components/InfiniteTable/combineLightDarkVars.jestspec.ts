import {
  combineLightDarkValue,
  combineLightDarkVars,
} from './combineLightDarkVars';
import { ThemeVars } from './vars.css';
import { LightVars } from './vars-default-light.css';
import { DarkVars } from './vars-default-dark.css';
import { BalsamLightVars } from './vars-balsam-light.css';
import { BalsamDarkVars } from './vars-balsam-dark.css';
import { MinimalistLightVars } from './vars-minimalist-light.css';
import { MinimalistDarkVars } from './vars-minimalist-dark.css';
import { OceanLightVars } from './vars-ocean-light.css';
import { OceanDarkVars } from './vars-ocean-dark.css';
import { PaperLightVars } from './vars-paper-light.css';
import { PaperDarkVars } from './vars-paper-dark.css';
import { SheetLightVars } from './vars-sheet-light.css';
import { SheetDarkVars } from './vars-sheet-dark.css';
import { TerminalLightVars } from './vars-terminal-light.css';
import { TerminalDarkVars } from './vars-terminal-dark.css';

describe('combineLightDarkValue', () => {
  it('returns identical values unchanged', () => {
    expect(combineLightDarkValue('#fff', '#fff')).toBe('#fff');
  });

  it('wraps differing color values in light-dark()', () => {
    expect(combineLightDarkValue('white', '#101419')).toBe(
      'light-dark(white, #101419)',
    );
  });

  it('maps inherit to currentColor inside light-dark()', () => {
    expect(combineLightDarkValue('inherit', 'var(--infinite-cell-color)')).toBe(
      'light-dark(currentColor, var(--infinite-cell-color))',
    );
  });

  it('wraps only the color component of border shorthands', () => {
    expect(
      combineLightDarkValue('1px solid #c6c6c6', '1px solid #2a323d'),
    ).toBe('1px solid light-dark(#c6c6c6, #2a323d)');
    expect(
      combineLightDarkValue(
        'var(--infinite-cell-border-width) solid var(--infinite-cell-border-color)',
        'var(--infinite-cell-border-width) solid #2a323d',
      ),
    ).toBe(
      'var(--infinite-cell-border-width) solid light-dark(var(--infinite-cell-border-color), #2a323d)',
    );
  });

  it('combines linear-gradient stops', () => {
    expect(
      combineLightDarkValue(
        'linear-gradient(to bottom, #f9f9fb, #ececf0)',
        'linear-gradient(to bottom, #272a2d, #1f2124)',
      ),
    ).toBe(
      'linear-gradient(to bottom, light-dark(#f9f9fb, #272a2d), light-dark(#ececf0, #1f2124))',
    );
  });
});

describe('combineLightDarkVars across all built-in dual-mode themes', () => {
  const THEMES: Array<
    [string, Record<string, string | number>, Record<string, string | number>]
  > = [
    ['default', LightVars as any, DarkVars as any],
    ['balsam', BalsamLightVars as any, BalsamDarkVars as any],
    ['minimalist', MinimalistLightVars as any, MinimalistDarkVars as any],
    ['ocean', OceanLightVars as any, OceanDarkVars as any],
    ['paper', PaperLightVars as any, PaperDarkVars as any],
    ['sheet', SheetLightVars as any, SheetDarkVars as any],
    ['terminal', TerminalLightVars as any, TerminalDarkVars as any],
  ];

  it.each(THEMES)(
    '%s emits valid light-dark() overrides and sets --infinite-theme-mode to auto',
    (_name, lightVars, darkVars) => {
      const combined = combineLightDarkVars(lightVars, darkVars);
      expect(combined[ThemeVars.themeMode]).toBe('auto');

      const entries = Object.entries(combined).filter(
        ([key]) => key !== ThemeVars.themeMode,
      );
      expect(entries.length).toBeGreaterThan(5);

      for (const [key, value] of entries) {
        expect(value).toContain('light-dark(');
        // Extract everything inside `light-dark(...)` and verify no border
        // keywords or CSS-wide `inherit` leaked inside a `<color>` argument.
        const match = /light-dark\((.+)\)/.exec(value);
        expect(match).not.toBeNull();
        const inner = match![1];
        expect({ key, inner }).not.toEqual(
          expect.objectContaining({
            inner: expect.stringMatching(
              /\b(solid|dashed|dotted|px|inherit)\b/,
            ),
          }),
        );
      }
    },
  );
});

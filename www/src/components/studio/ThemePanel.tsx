'use client';

import * as React from 'react';

import { THEME_VARS, type ThemeVarMeta } from '@www/utils/themeVars';
import { SITE_THEMES } from '../themes/registry';
import { accentFollowerCount, withVar } from './accent';
import { Section, Segmented } from './controls';
import { FRAMEWORK_DOCS_PREFIX, type GridSpec, type ThemeSpec } from './spec';

/** the variables most themes are tuned with, shown first */
const ESSENTIALS = [
  '--infinite-accent-color',
  '--infinite-background',
  '--infinite-color',
  '--infinite-row-background',
  '--infinite-row-odd-background',
  '--infinite-row-hover-background',
  '--infinite-row-selected-background',
  '--infinite-header-background',
  '--infinite-header-color',
  '--infinite-cell-border-color',
  '--infinite-font-family',
  '--infinite-font-size',
  '--infinite-row-height',
  '--infinite-column-header-height',
  '--infinite-border-radius',
];

// icons are SVG data URIs: not something to type in a text field
const EDITABLE_VARS = THEME_VARS.filter(
  (meta) => !meta.name.startsWith('--infinite-icon-'),
);
const VARS_BY_NAME = new Map(EDITABLE_VARS.map((meta) => [meta.name, meta]));

/** a CSS color that <input type="color"> can show, when the value is a hex color */
function hexOf(value: string) {
  const hex = value.trim();
  if (/^#[0-9a-f]{6}$/i.test(hex)) return hex;
  if (/^#[0-9a-f]{3}$/i.test(hex)) {
    return `#${hex
      .slice(1)
      .split('')
      .map((char) => char + char)
      .join('')}`;
  }
  return null;
}

/**
 * The value a variable has in the preview grid (computed), to show as a
 * placeholder. `element` is the grid or an element around it; the grid may
 * still be on its way (the rows are loading), so this waits for it.
 */
function useComputedVars(element: HTMLElement | null, deps: unknown[]) {
  const [values, setValues] = React.useState<Record<string, string>>({});
  React.useEffect(() => {
    if (!element) return;
    const started = performance.now();
    let frame = 0;
    const read = () => {
      const target = element.matches('.Infinite')
        ? element
        : element.querySelector('.Infinite');
      if (!target) {
        if (performance.now() - started < 10_000) {
          frame = requestAnimationFrame(read);
        }
        return;
      }
      const style = getComputedStyle(target);
      const next: Record<string, string> = {};
      for (const meta of EDITABLE_VARS) {
        next[meta.name] = style.getPropertyValue(meta.name).trim();
      }
      setValues(next);
    };
    frame = requestAnimationFrame(read);
    return () => cancelAnimationFrame(frame);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [element, ...deps]);
  return values;
}

function VarRow(props: {
  meta: ThemeVarMeta;
  value: string;
  computed: string;
  onChange: (value: string) => void;
}) {
  const { meta } = props;
  const hex = hexOf(props.value || props.computed);
  return (
    <div
      className={`studio-var ${props.value ? 'studio-var--set' : ''}`}
      title={meta.description || meta.name}
    >
      <span className="studio-var__label">
        {meta.label}
        <code>{meta.name.replace('--infinite-', '')}</code>
      </span>
      <span className="studio-var__input">
        {meta.kind === 'color' ? (
          <input
            type="color"
            aria-label={`${meta.label} color`}
            value={hex ?? '#000000'}
            onChange={(event) => props.onChange(event.target.value)}
          />
        ) : null}
        <input
          className="studio-input"
          value={props.value}
          placeholder={props.computed || 'inherited'}
          aria-label={meta.label}
          onChange={(event) => props.onChange(event.target.value)}
        />
        {props.value ? (
          <button
            type="button"
            className="studio-var__reset"
            aria-label="Reset"
            onClick={() => props.onChange('')}
          >
            ×
          </button>
        ) : null}
      </span>
    </div>
  );
}

export function ThemePanel(props: {
  spec: GridSpec;
  onChange: (spec: GridSpec) => void;
  previewElement: HTMLElement | null;
}) {
  const { spec } = props;
  const { theme } = spec;
  const [query, setQuery] = React.useState('');
  const [showAll, setShowAll] = React.useState(false);
  const setTheme = (patch: Partial<ThemeSpec>) =>
    props.onChange({ ...spec, theme: { ...theme, ...patch } });
  const setVar = (name: string, value: string) =>
    setTheme({ vars: withVar(theme.vars, name, value) });
  const followers = accentFollowerCount(theme.vars);

  const computed = useComputedVars(props.previewElement, [
    theme.name,
    theme.mode,
    theme.density,
    theme.vars,
  ]);
  const changed = Object.keys(theme.vars).length;

  const q = query.trim().toLowerCase();
  const listed = q
    ? EDITABLE_VARS.filter((meta) =>
        `${meta.name} ${meta.label} ${meta.group}`.toLowerCase().includes(q),
      )
    : showAll
    ? EDITABLE_VARS
    : ESSENTIALS.map((name) => VARS_BY_NAME.get(name)).filter(
        (meta): meta is ThemeVarMeta => !!meta,
      );

  const groups = new Map<string, ThemeVarMeta[]>();
  for (const meta of listed) {
    const group = q || showAll ? meta.group : 'Essentials';
    groups.set(group, [...(groups.get(group) ?? []), meta]);
  }

  return (
    <div className="studio-stack">
      <Section
        title="Theme"
        docs={`${FRAMEWORK_DOCS_PREFIX[spec.framework]}/docs/learn/theming`}
      >
        <div className="studio-themes">
          {SITE_THEMES.map((item) => (
            <button
              key={item.id}
              type="button"
              className="studio-theme"
              aria-pressed={theme.name === item.id}
              title={item.description}
              onClick={() => setTheme({ name: item.id })}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="studio-row studio-row--wrap">
          <Segmented
            size="sm"
            label="Mode"
            value={theme.mode}
            options={[
              { id: 'light', label: 'Light' },
              { id: 'dark', label: 'Dark' },
            ]}
            onChange={(mode) => setTheme({ mode })}
          />
          <Segmented
            size="sm"
            label="Density"
            value={theme.density}
            options={[
              { id: 'compact', label: 'Compact' },
              { id: 'comfortable', label: 'Comfortable' },
              { id: 'spacious', label: 'Spacious' },
            ]}
            onChange={(density) => setTheme({ density })}
          />
        </div>
      </Section>

      <Section
        title="CSS variables"
        docs={`${
          FRAMEWORK_DOCS_PREFIX[spec.framework]
        }/docs/learn/theming/css-variables`}
        aside={
          changed ? (
            <button
              type="button"
              className="studio-link"
              onClick={() => setTheme({ vars: {} })}
            >
              Reset {changed}
            </button>
          ) : null
        }
      >
        {followers ? (
          <p className="studio-muted">
            The theme colors the active cell, selected rows and flashing on its
            own, so the accent sets {followers} more variables to follow it.
            They are listed under Show all; change any of them, or reset the
            accent to remove them.
          </p>
        ) : null}
        <input
          className="studio-input"
          placeholder={`Search ${EDITABLE_VARS.length} variables`}
          value={query}
          onChange={(event) => setQuery(event.target.value)}
        />
        {[...groups].map(([group, metas]) => (
          <div key={group} className="studio-vars">
            <h4>{group}</h4>
            {metas.map((meta) => (
              <VarRow
                key={meta.name}
                meta={meta}
                value={theme.vars[meta.name] ?? ''}
                computed={computed[meta.name] ?? ''}
                onChange={(value) => setVar(meta.name, value)}
              />
            ))}
          </div>
        ))}
        {!q ? (
          <button
            type="button"
            className="studio-link"
            onClick={() => setShowAll(!showAll)}
          >
            {showAll
              ? 'Show the essentials only'
              : `Show all ${EDITABLE_VARS.length} variables`}
          </button>
        ) : null}
      </Section>
    </div>
  );
}

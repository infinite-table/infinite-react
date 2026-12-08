/*
 * The accent color. The library derives only a few values from
 * --infinite-accent-color (focus outline, resize handle, filter focus); each
 * theme sets the colors that show its accent most (the active cell, selected
 * rows, flashing) to fixed values. So when the accent changes in Studio, these
 * follow it: they are set as expressions of the accent, as
 * components/home/demos/site-grid.css does to re-accent the site's grids.
 *
 * They are declared next to the accent (the element with the theme classes),
 * so `var(--infinite-accent-color)` resolves to the new color there.
 */

export const ACCENT_VAR = '--infinite-accent-color';

export const ACCENT_FOLLOWERS: Record<string, string> = {
  '--infinite-active-cell-border-color': 'var(--infinite-accent-color)',
  '--infinite-active-row-border-color': 'var(--infinite-accent-color)',
  '--infinite-selected-cell-border-color': 'var(--infinite-accent-color)',
  '--infinite-row-selected-background':
    'color-mix(in srgb, var(--infinite-accent-color) 14%, var(--infinite-background))',
  '--infinite-row-selected-hover-background':
    'color-mix(in srgb, var(--infinite-accent-color) 20%, var(--infinite-background))',
  '--infinite-flashing-background':
    'color-mix(in srgb, var(--infinite-accent-color) 25%, transparent)',
};

/**
 * Sets one variable. The accent brings its followers along, except the ones
 * the user changed to something else; clearing it removes the followers that
 * still hold their accent expression.
 */
export function withVar(
  vars: Record<string, string>,
  name: string,
  value: string,
): Record<string, string> {
  const next = { ...vars };
  if (value) next[name] = value;
  else delete next[name];

  if (name !== ACCENT_VAR) return next;

  for (const [follower, expression] of Object.entries(ACCENT_FOLLOWERS)) {
    const current = next[follower];
    if (value && (current === undefined || current === expression)) {
      next[follower] = expression;
    } else if (!value && current === expression) {
      delete next[follower];
    }
  }
  return next;
}

/** how many followers hold their accent expression */
export function accentFollowerCount(vars: Record<string, string>) {
  return Object.entries(ACCENT_FOLLOWERS).filter(
    ([name, expression]) => vars[name] === expression,
  ).length;
}

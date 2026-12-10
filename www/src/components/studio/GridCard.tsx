'use client';

/*
 * One saved grid on Studio's start screen. The card opens it (a real link, so
 * it also opens in a new tab); the menu in its corner renames, shares,
 * duplicates and deletes it. A rename happens in place, on the name.
 */

import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import * as React from 'react';

import { FrameworkLogo } from '@www/components/home/FrameworkLogo';

import { GridThumbnail } from './GridThumbnail';
import { MAX_NAME_LENGTH, type SavedGridSummary, savedGridUrl } from './saved';
import { SwitchTrack } from './ShareControls';
import { FRAMEWORKS } from './spec';

const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });
const DATE_TIME = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'full',
  timeStyle: 'short',
});
const AGO = new Intl.RelativeTimeFormat('en', { numeric: 'auto' });

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

/** "5 minutes ago", "yesterday", and the date once it is a week old */
function whenText(time: number, now: number) {
  const passed = now - time;
  if (passed < MINUTE) return 'just now';
  if (passed < HOUR) return AGO.format(-Math.floor(passed / MINUTE), 'minute');
  if (passed < DAY) return AGO.format(-Math.floor(passed / HOUR), 'hour');
  if (passed < 7 * DAY) return AGO.format(-Math.floor(passed / DAY), 'day');
  return DATE.format(time);
}

function NameField(props: {
  name: string;
  /** how the visitor finished: Enter and Escape put the focus back */
  onDone: (name: string | null, fromKeyboard: boolean) => void;
}) {
  const [name, setName] = React.useState(props.name);
  const ref = React.useRef<HTMLInputElement>(null);
  const settled = React.useRef(false);
  const finished = React.useRef(false);
  const hintId = React.useId();

  const finish = (value: string | null, fromKeyboard: boolean) => {
    // Enter removes the field, which can also blur it
    if (finished.current) return;
    finished.current = true;
    props.onDone(value, fromKeyboard);
  };

  React.useEffect(() => {
    const focus = () => {
      ref.current?.focus();
      ref.current?.select();
    };
    focus();
    // again a frame later: the menu that "Rename" was chosen in hands the
    // focus back to its button as it closes. Until then a blur is that, not
    // the visitor leaving the field.
    const frame = requestAnimationFrame(() => {
      focus();
      settled.current = true;
    });
    return () => cancelAnimationFrame(frame);
  }, []);

  return (
    <>
      <input
        ref={ref}
        className="studio-input studio-card__input"
        value={name}
        maxLength={MAX_NAME_LENGTH}
        aria-label={`New name for ${props.name}`}
        aria-describedby={hintId}
        onChange={(event) => setName(event.target.value)}
        onKeyDown={(event) => {
          // the Enter that ends an IME composition is part of the name
          if (event.nativeEvent.isComposing) return;
          if (event.key === 'Enter') finish(name, true);
          if (event.key === 'Escape') finish(null, true);
        }}
        onBlur={() => {
          if (settled.current) finish(name, false);
        }}
      />
      <p id={hintId} className="studio-card__meta">
        Enter saves, Esc cancels
      </p>
    </>
  );
}

export function GridCard(props: {
  grid: SavedGridSummary;
  /** the site's mode, for a grid that came without a preview */
  mode: 'light' | 'dark';
  now: number;
  /** what is being done to the grid: "Deleting…" */
  busy?: string;
  renaming: boolean;
  onOpen: () => void;
  onRename: () => void;
  onRenamed: (name: string | null, fromKeyboard: boolean) => void;
  onDuplicate: () => void;
  /** shares its link, or makes it private again */
  onShare: (shared: boolean) => void;
  onDelete: () => void;
}) {
  const { grid, busy } = props;
  const framework = FRAMEWORKS.find((item) => item.id === grid.framework);
  return (
    <li
      className={`studio-card ${busy ? 'studio-card--busy' : ''}`}
      data-grid={grid.id}
      aria-busy={busy ? true : undefined}
    >
      <GridThumbnail preview={grid.preview} mode={props.mode} />
      <div className="studio-card__foot">
        <div className="studio-card__text">
          {props.renaming ? (
            <NameField name={grid.name} onDone={props.onRenamed} />
          ) : (
            <>
              {/* covers the card (its ::after), under the menu button */}
              <a
                className="studio-card__name"
                href={savedGridUrl(grid.id)}
                title={grid.name}
                onClick={(event) => {
                  if (
                    event.metaKey ||
                    event.ctrlKey ||
                    event.shiftKey ||
                    event.altKey
                  ) {
                    return;
                  }
                  event.preventDefault();
                  if (!busy) props.onOpen();
                }}
              >
                {grid.name}
              </a>
              <p className="studio-card__meta">
                {framework ? (
                  <>
                    <FrameworkLogo framework={framework.id} />
                    {framework.label}
                    <span aria-hidden="true">·</span>
                  </>
                ) : null}
                {busy ?? (
                  <>
                    <time
                      dateTime={new Date(grid.updatedAt).toISOString()}
                      title={`Last saved ${DATE_TIME.format(grid.updatedAt)}`}
                    >
                      {whenText(grid.updatedAt, props.now)}
                    </time>
                    {grid.shared ? (
                      <>
                        <span aria-hidden="true">·</span>
                        <span title="Anyone with the link can open it">
                          Shared
                        </span>
                      </>
                    ) : null}
                  </>
                )}
              </p>
            </>
          )}
        </div>
        {props.renaming ? null : (
          <Menu>
            <MenuButton
              className="studio-card__more"
              aria-label={`Actions for ${grid.name}`}
              disabled={!!busy}
            >
              <svg
                viewBox="0 0 16 16"
                width="16"
                height="16"
                aria-hidden="true"
              >
                <g fill="currentColor">
                  <circle cx="3" cy="8" r="1.4" />
                  <circle cx="8" cy="8" r="1.4" />
                  <circle cx="13" cy="8" r="1.4" />
                </g>
              </svg>
            </MenuButton>
            <MenuItems
              anchor={{ to: 'bottom end', gap: 4 }}
              className="studio-menu studio-menu--card"
              modal={false}
            >
              <MenuItem>
                <button
                  type="button"
                  className="studio-menu__item"
                  onClick={props.onRename}
                >
                  Rename
                </button>
              </MenuItem>
              <MenuItem>
                <button
                  type="button"
                  className="studio-menu__item"
                  onClick={props.onDuplicate}
                >
                  Duplicate
                </button>
              </MenuItem>
              <div className="studio-menu__separator" role="separator" />
              {/* a menu item can't be a switch (Headless UI sets its role):
                  the state is in its name */}
              <MenuItem>
                <button
                  type="button"
                  className="studio-menu__item"
                  title={
                    grid.shared
                      ? 'Anyone with the link can open it. Choose to make it private.'
                      : 'Only you can open it. Choose to share its link.'
                  }
                  onClick={() => props.onShare(!grid.shared)}
                >
                  <SwitchTrack on={grid.shared} />
                  <span className="studio-menu__name">
                    Shared
                    <span className="studio-sr">
                      {grid.shared ? ', on' : ', off'}
                    </span>
                  </span>
                </button>
              </MenuItem>
              <div className="studio-menu__separator" role="separator" />
              <MenuItem>
                <button
                  type="button"
                  className="studio-menu__item studio-menu__item--danger"
                  onClick={props.onDelete}
                >
                  Delete…
                </button>
              </MenuItem>
            </MenuItems>
          </Menu>
        )}
      </div>
    </li>
  );
}

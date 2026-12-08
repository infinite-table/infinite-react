'use client';

/*
 * "Your grids" in Studio's top bar: the signed-in visitor's saved grids, to
 * switch between them without going back to the start screen. Visitors who
 * aren't signed in get a sign-in entry instead.
 *
 * The list is read each time the menu opens, so it shows a grid saved a
 * moment ago.
 */

import { Menu, MenuButton, MenuItem, MenuItems } from '@headlessui/react';
import * as React from 'react';

import { type Account, useAccount } from '@www/components/auth/account';
import { FrameworkLogo } from '@www/components/home/FrameworkLogo';

import { listGrids, SAVING_AVAILABLE, type SavedGridSummary } from './saved';
import type { Framework } from './spec';

const DATE = new Intl.DateTimeFormat(undefined, { dateStyle: 'medium' });

function isFramework(value: string): value is Framework {
  return value === 'react' || value === 'vue' || value === 'angular';
}

type MenuProps = {
  /** the saved grid open in the editor, if any */
  currentId: string | null;
  onOpen: (id: string) => void;
  onNew: () => void;
  /** the start screen, where grids are renamed, duplicated and deleted */
  onManage: () => void;
};

function Caret() {
  return (
    <svg viewBox="0 0 10 6" width="10" height="6" aria-hidden="true">
      <path
        d="M1 1l4 4 4-4"
        fill="none"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/** rendered while the menu is open */
function GridsList(props: MenuProps & { account: Account }) {
  const { account } = props;
  const [grids, setGrids] = React.useState<SavedGridSummary[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const signedIn = account.isLoaded && account.isSignedIn;

  React.useEffect(() => {
    if (!signedIn) return;
    let cancelled = false;
    listGrids(account).then(
      (list) => !cancelled && setGrids(list),
      (reason: Error) => !cancelled && setError(reason.message),
    );
    return () => {
      cancelled = true;
    };
    // one read per opening
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn]);

  if (!account.isLoaded) {
    return <p className="studio-menu__note">Loading…</p>;
  }
  if (!account.isSignedIn) {
    return (
      <>
        <p className="studio-menu__note">
          Sign in to save grids under a name and switch between them here.
        </p>
        <MenuItem>
          <button
            type="button"
            className="studio-menu__item"
            onClick={() => account.openSignIn()}
          >
            Sign in
          </button>
        </MenuItem>
      </>
    );
  }

  return (
    <>
      {error ? (
        // its own node (the key), so screen readers announce it
        <p key="error" className="studio-menu__note studio-error" role="alert">
          {error}
        </p>
      ) : grids === null ? (
        <p key="loading" className="studio-menu__note">
          Loading…
        </p>
      ) : grids.length === 0 ? (
        <p className="studio-menu__note">
          Nothing saved yet. Save this grid and it shows up here.
        </p>
      ) : (
        <div className="studio-menu__list">
          {grids.map((grid) => {
            const current = grid.id === props.currentId;
            return (
              <MenuItem key={grid.id}>
                <button
                  type="button"
                  className="studio-menu__item"
                  aria-current={current || undefined}
                  onClick={() => (current ? undefined : props.onOpen(grid.id))}
                >
                  <span className="studio-menu__check" aria-hidden="true">
                    {current ? '✓' : ''}
                  </span>
                  {isFramework(grid.framework) ? (
                    <FrameworkLogo framework={grid.framework} />
                  ) : null}
                  <span className="studio-menu__name">{grid.name}</span>
                  <span className="studio-menu__date">
                    {DATE.format(grid.updatedAt)}
                  </span>
                </button>
              </MenuItem>
            );
          })}
        </div>
      )}
      {/* Only once the list is there: with these two in the menu from the
          start, a menu opened from the keyboard would begin on "New grid",
          below the grids that arrive a moment later. */}
      {error || grids !== null ? (
        <>
          <div className="studio-menu__separator" role="separator" />
          <MenuItem>
            <button
              type="button"
              className="studio-menu__item"
              onClick={props.onNew}
            >
              <span className="studio-menu__check" aria-hidden="true">
                +
              </span>
              <span className="studio-menu__name">New grid</span>
            </button>
          </MenuItem>
          <MenuItem>
            <button
              type="button"
              className="studio-menu__item studio-menu__item--muted"
              onClick={props.onManage}
            >
              <span className="studio-menu__check" aria-hidden="true" />
              <span className="studio-menu__name">Manage all grids</span>
            </button>
          </MenuItem>
        </>
      ) : null}
    </>
  );
}

export function GridsMenu(props: MenuProps) {
  const account = useAccount();
  if (!account || !SAVING_AVAILABLE) return null;
  return (
    <Menu>
      <MenuButton
        className="studio-button studio-bar__grids"
        aria-label="Your grids"
        title="Your grids"
      >
        <Caret />
      </MenuButton>
      <MenuItems
        anchor={{ to: 'bottom start', gap: 6 }}
        className="studio-menu studio-menu--grids"
        modal={false}
      >
        <GridsList {...props} account={account} />
      </MenuItems>
    </Menu>
  );
}

'use client';

/*
 * "Your grids" on Studio's start screen: the signed-in visitor's saved grids,
 * to open, duplicate or delete. Visitors who aren't signed in get a sign-in
 * button instead.
 */

import * as React from 'react';

import { useAccount } from '@www/components/auth/account';
import { FrameworkLogo } from '@www/components/home/FrameworkLogo';

import {
  createGrid,
  deleteGrid,
  getGrid,
  listGrids,
  SAVING_AVAILABLE,
  type SavedGridSummary,
} from './saved';
import type { Framework } from './spec';

const DATE = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
});

function isFramework(value: string): value is Framework {
  return value === 'react' || value === 'vue' || value === 'angular';
}

export function SavedGrids(props: { onOpen: (id: string) => void }) {
  const account = useAccount();
  const [grids, setGrids] = React.useState<SavedGridSummary[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<string | null>(null);
  // "Try again" after a list that didn't load
  const [attempt, setAttempt] = React.useState(0);

  const signedIn = !!account?.isLoaded && account.isSignedIn;
  const userId = account?.userId;

  React.useEffect(() => {
    // a message from before (another load, another account) is over
    setError(null);
    if (!account || !signedIn) {
      setGrids(null);
      return;
    }
    let cancelled = false;
    listGrids(account).then(
      (list) => !cancelled && setGrids(list),
      (reason: Error) => !cancelled && setError(reason.message),
    );
    return () => {
      cancelled = true;
    };
    // a new list per signed-in user, not per token refresh
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [signedIn, userId, attempt]);

  if (!account || !SAVING_AVAILABLE || !account.isLoaded) return null;

  if (!account.isSignedIn) {
    return (
      <div className="studio-saved studio-saved--signed-out">
        <p className="studio-muted">
          Sign in to save your grids, come back to them and share them with a
          short link.
        </p>
        <button
          type="button"
          className="studio-button"
          onClick={() => account.openSignIn()}
        >
          Sign in
        </button>
      </div>
    );
  }

  const act = async (id: string, action: () => Promise<void>) => {
    setBusy(id);
    setError(null);
    try {
      await action();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setBusy(null);
    }
  };

  const duplicate = (grid: SavedGridSummary) =>
    act(grid.id, async () => {
      const full = await getGrid(grid.id, account);
      const name = `${grid.name} (copy)`;
      const copy = await createGrid(account, name, {
        ...full.spec,
        title: name,
      });
      setGrids((list) => [copy, ...(list ?? [])]);
    });

  const remove = (grid: SavedGridSummary) => {
    if (!window.confirm(`Delete “${grid.name}”? Its link stops working.`)) {
      return;
    }
    act(grid.id, async () => {
      await deleteGrid(account, grid.id);
      setGrids((list) => (list ?? []).filter((item) => item.id !== grid.id));
    });
  };

  return (
    <section className="studio-saved" aria-label="Your grids">
      <h2>Your grids</h2>
      {error ? <p className="studio-error">{error}</p> : null}
      {grids === null ? (
        // the list didn't load: the message above says why
        error ? (
          <button
            type="button"
            className="studio-button"
            onClick={() => setAttempt((count) => count + 1)}
          >
            Try again
          </button>
        ) : (
          <p className="studio-muted">Loading…</p>
        )
      ) : grids.length === 0 ? (
        <p className="studio-muted">
          Nothing saved yet: grids you save from the editor show up here.
        </p>
      ) : (
        <ul className="studio-saved__list">
          {grids.map((grid) => (
            <li key={grid.id} className="studio-saved__item">
              <button
                type="button"
                className="studio-saved__open"
                disabled={busy === grid.id}
                onClick={() => props.onOpen(grid.id)}
              >
                {isFramework(grid.framework) ? (
                  <FrameworkLogo framework={grid.framework} />
                ) : null}
                <span className="studio-saved__name">{grid.name}</span>
                <span className="studio-saved__date">
                  {DATE.format(grid.updatedAt)}
                </span>
              </button>
              <button
                type="button"
                className="studio-link"
                disabled={busy === grid.id}
                onClick={() => duplicate(grid)}
              >
                Duplicate
              </button>
              <button
                type="button"
                className="studio-link studio-link--danger"
                disabled={busy === grid.id}
                onClick={() => remove(grid)}
              >
                Delete
              </button>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}

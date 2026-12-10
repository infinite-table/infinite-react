'use client';

/*
 * "Your grids" on Studio's start screen: the signed-in visitor's saved grids
 * as cards (GridCard.tsx), to open, rename, share, duplicate (which opens the
 * copy) or delete. Visitors who aren't signed in get a sign-in button instead.
 */

import {
  Dialog,
  DialogBackdrop,
  DialogPanel,
  DialogTitle,
} from '@headlessui/react';
import * as React from 'react';

import { useAccount } from '@www/components/auth/account';
import { useSiteMode } from '@www/components/home/demos/shared';

import { GridCard } from './GridCard';
import {
  copyName,
  createGrid,
  deleteGrid,
  getGrid,
  listGrids,
  renameGrid,
  SAVING_AVAILABLE,
  type SavedGridSummary,
  setGridShared,
} from './saved';

/** how many cards show before "Show all" */
const FIRST = 8;

/** what is being done to a grid, and the name it is getting */
type Busy = { text: string; name?: string };

export function SavedGrids(props: { onOpen: (id: string) => void }) {
  const account = useAccount();
  const mode = useSiteMode();
  const [grids, setGrids] = React.useState<SavedGridSummary[] | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const [busy, setBusy] = React.useState<Record<string, Busy>>({});
  const [showAll, setShowAll] = React.useState(false);
  // "Try again" after a list that didn't load
  const [attempt, setAttempt] = React.useState(0);
  const [renaming, setRenaming] = React.useState<string | null>(null);
  // the grid the delete dialog is about; it keeps its name while it closes
  const [deleting, setDeleting] = React.useState<SavedGridSummary | null>(null);
  const [confirming, setConfirming] = React.useState(false);

  const onScreen = React.useRef(false);
  React.useEffect(() => {
    onScreen.current = true;
    return () => {
      onScreen.current = false;
    };
  }, []);

  // "5 minutes ago" stays true
  const [now, setNow] = React.useState(() => Date.now());
  React.useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 60_000);
    return () => window.clearInterval(timer);
  }, []);

  // What had the focus goes away with a finished rename and a deleted card:
  // the focus moves to this card, or it would fall to the page.
  const listRef = React.useRef<HTMLUListElement>(null);
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const focusNext = React.useRef<{ id?: string; target: string } | null>(null);
  React.useEffect(() => {
    const next = focusNext.current;
    if (!next) return;
    const element = next.id
      ? listRef.current?.querySelector<HTMLElement>(
          `[data-grid="${CSS.escape(next.id)}"] ${next.target}`,
        )
      : headingRef.current;
    // a button that is busy can't take it yet: the next render tries again
    if (!element || (element as HTMLButtonElement).disabled) return;
    focusNext.current = null;
    const active = document.activeElement;
    if (!active || active === document.body) element.focus();
  }, [renaming, grids, busy]);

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
      (list) => {
        if (cancelled) return;
        setNow(Date.now());
        setGrids(list);
      },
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

  const act = async (id: string, doing: Busy, action: () => Promise<void>) => {
    setBusy((all) => ({ ...all, [id]: doing }));
    setError(null);
    try {
      await action();
    } catch (reason) {
      setError((reason as Error).message);
    } finally {
      setNow(Date.now());
      setBusy(({ [id]: _done, ...others }) => others);
    }
  };

  const duplicate = (grid: SavedGridSummary) =>
    act(grid.id, { text: 'Duplicating…' }, async () => {
      const full = await getGrid(grid.id, account);
      const name = copyName(
        grid.name,
        (grids ?? []).map((item) => item.name),
      );
      const copy = await createGrid(account, name, {
        ...full.spec,
        title: name,
      });
      setGrids((list) => [copy, ...(list ?? [])]);
      // unless the visitor has opened something else in the meantime
      if (onScreen.current) props.onOpen(copy.id);
    });

  const rename = (
    grid: SavedGridSummary,
    typed: string | null,
    fromKeyboard: boolean,
  ) => {
    // another card's rename may have started: this one ended by losing the
    // focus to it
    setRenaming((current) => (current === grid.id ? null : current));
    if (fromKeyboard) {
      focusNext.current = { id: grid.id, target: '.studio-card__more' };
    }
    const name = typed?.trim();
    if (!name || name === grid.name) return;
    act(grid.id, { text: 'Renaming…', name }, async () => {
      const renamed = await renameGrid(account, grid.id, name);
      setGrids((list) =>
        (list ?? []).map((item) =>
          item.id === grid.id ? { ...item, ...renamed } : item,
        ),
      );
    });
  };

  const share = (grid: SavedGridSummary, shared: boolean) => {
    // the menu gives the focus back to its button, which is busy until then
    focusNext.current = { id: grid.id, target: '.studio-card__more' };
    return act(
      grid.id,
      { text: shared ? 'Sharing…' : 'Making it private…' },
      async () => {
        const changed = await setGridShared(account, grid.id, shared);
        setGrids((list) =>
          (list ?? []).map((item) =>
            item.id === grid.id ? { ...item, ...changed } : item,
          ),
        );
      },
    );
  };

  const remove = (grid: SavedGridSummary) =>
    act(grid.id, { text: 'Deleting…' }, async () => {
      await deleteGrid(account, grid.id);
      const list = grids ?? [];
      const index = list.findIndex((item) => item.id === grid.id);
      focusNext.current = {
        id: (list[index + 1] ?? list[index - 1])?.id,
        target: '.studio-card__name',
      };
      setGrids((all) => (all ?? []).filter((item) => item.id !== grid.id));
    });

  const shown = showAll ? grids : grids?.slice(0, FIRST);

  return (
    <section className="studio-saved" aria-label="Your grids">
      <h2 ref={headingRef} tabIndex={-1}>
        Your grids
        {grids?.length ? (
          <span className="studio-saved__count">{grids.length}</span>
        ) : null}
      </h2>
      {error ? (
        <p className="studio-error" role="alert">
          {error}
        </p>
      ) : null}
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
          <div className="studio-cards" role="status" aria-label="Loading">
            {[0, 1, 2, 3].map((index) => (
              <div key={index} className="studio-card studio-card--loading" />
            ))}
          </div>
        )
      ) : grids.length === 0 ? (
        <p className="studio-muted">
          Nothing saved yet: grids you save from the editor show up here.
        </p>
      ) : (
        <>
          <ul className="studio-cards" ref={listRef}>
            {shown!.map((grid) => {
              const doing = busy[grid.id];
              return (
                <GridCard
                  key={grid.id}
                  grid={doing?.name ? { ...grid, name: doing.name } : grid}
                  mode={mode}
                  now={now}
                  busy={doing?.text}
                  renaming={renaming === grid.id}
                  onOpen={() => props.onOpen(grid.id)}
                  onRename={() => setRenaming(grid.id)}
                  onRenamed={(name, fromKeyboard) =>
                    rename(grid, name, fromKeyboard)
                  }
                  onDuplicate={() => void duplicate(grid)}
                  onShare={(shared) => void share(grid, shared)}
                  onDelete={() => {
                    setDeleting(grid);
                    setConfirming(true);
                  }}
                />
              );
            })}
          </ul>
          {grids.length > FIRST ? (
            <button
              type="button"
              className="studio-button studio-saved__all"
              aria-expanded={showAll}
              onClick={() => setShowAll(!showAll)}
            >
              {showAll ? 'Show fewer' : `Show all ${grids.length}`}
            </button>
          ) : null}
        </>
      )}

      {/* always mounted: Headless UI makes the page inert only for a dialog
          it has seen closed */}
      <Dialog
        open={confirming}
        onClose={() => setConfirming(false)}
        className="studio-dialog"
      >
        <DialogBackdrop className="studio-dialog__backdrop" />
        <div className="studio-dialog__wrap">
          <DialogPanel className="studio-dialog__panel">
            <DialogTitle className="studio-dialog__title">
              Delete “{deleting?.name}”?
            </DialogTitle>
            <p className="studio-muted">
              Its link stops working, also for the people you shared it with.
              This can’t be undone.
            </p>
            <div className="studio-dialog__actions">
              <button
                type="button"
                className="studio-button"
                data-autofocus
                onClick={() => setConfirming(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="studio-button studio-button--danger"
                onClick={() => {
                  setConfirming(false);
                  if (deleting) void remove(deleting);
                }}
              >
                Delete
              </button>
            </div>
          </DialogPanel>
        </div>
      </Dialog>
    </section>
  );
}

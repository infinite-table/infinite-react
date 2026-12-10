'use client';

/*
 * Infinite Table Studio (/studio): choose a framework and some data, then
 * configure the columns, the features and the theme on a live grid, and
 * export the code. The whole configuration is a GridSpec (spec.ts), kept in
 * the URL (share.ts) so any state can be shared as a link.
 *
 * Signed-in visitors can also save grids (saved.ts): a saved grid opens at
 * `?g=<id>`, and `?g=<id>&s=…` while it has unsaved changes. A saved grid is
 * private until its owner shares it (ShareControls.tsx): anyone else who
 * opens its link is told so (PrivateGrid).
 */

import { useFrameworkPreference } from '@thedatagrid/docs-kit/frameworks/react';
import * as React from 'react';

import { type Account, useAccount } from '@www/components/auth/account';
import { useSiteMode } from '@www/components/home/demos/shared';
import { FrameworkLogo } from '@www/components/home/FrameworkLogo';
import { docsFrameworks } from '@www/utils/docsFrameworks';

import { generateProject } from './codegen/frameworks';
import { ColumnsPanel } from './ColumnsPanel';
import { Field, Section, Segmented, Select } from './controls';
import { type DataChoice, DataPicker } from './DataPicker';
import { CodeView, ExportPanel } from './ExportPanel';
import { FeaturesPanel } from './FeaturesPanel';
import { FramePreview, type FrameRuntimes } from './FramePreview';
import { GridsMenu } from './GridsMenu';
import type { SandboxVersions } from './sandbox';
import { GridPreview, useSpecRows } from './runtime';
import {
  createGrid,
  getGrid,
  isChanged,
  isMissingOrPrivate,
  SAVING_AVAILABLE,
  savedGridUrl,
  setGridShared,
  updateGrid,
} from './saved';
import { SavedGrids } from './SavedGrids';
import {
  LeaveDialog,
  type NamePromptState,
  SaveControls,
} from './SaveControls';
import { decodeSpec, encodeSpec } from './share';
import { CopyLink, SharedSwitch } from './ShareControls';
import { specFromDataset, specFromRows } from './sources';
import {
  FRAMEWORKS,
  type Framework,
  type GridSpec,
  emptySpec,
  normalizeSpec,
} from './spec';
import { ThemePanel } from './ThemePanel';

import '@www/components/home/demos/demo-themes.css';
import './studio.css';

type Tab = 'data' | 'columns' | 'features' | 'theme' | 'export';

const TABS: { id: Tab; label: string }[] = [
  { id: 'data', label: 'Data' },
  { id: 'columns', label: 'Columns' },
  { id: 'features', label: 'Features' },
  { id: 'theme', label: 'Theme' },
  { id: 'export', label: 'Export' },
];

const LIMITS = [1000, 5000, 10000, 50000];

function isFramework(value: unknown): value is Framework {
  return FRAMEWORKS.some((framework) => framework.id === value);
}

/** the saved grid open in the editor */
type Saved = {
  id: string;
  /**
   * The account that owns it, once the API told that account so. Save
   * updates the grid only while that account is signed in; anyone else
   * (signed out, another account) saves a copy.
   */
  owner: string | null;
  /** the spec as last saved */
  spec: GridSpec;
  /** anyone with the link can open it; otherwise only its owner */
  shared: boolean;
};

type Located = { spec: GridSpec; saved: Saved | null; notice?: string };

/**
 * A saved grid's link that doesn't open for the visitor: someone else's
 * private grid, or a grid that no longer exists (the API doesn't tell which).
 */
type Unavailable = { unavailable: string };

/** the grid the address points at: `?s=` (a share link), `?g=` (a saved grid) or both */
async function readLocation(
  account: Account | null,
): Promise<Located | Unavailable | null> {
  const params = new URLSearchParams(window.location.search);
  const shared = params.get('s');
  const savedId = params.get('g');
  if (!shared && !savedId) return null;
  if (!savedId) return { spec: await decodeSpec(shared!), saved: null };

  let grid: Awaited<ReturnType<typeof getGrid>> | null = null;
  let notice: string | undefined;
  try {
    grid = await getGrid(savedId, account);
  } catch (error) {
    if (!shared && isMissingOrPrivate(error)) return { unavailable: savedId };
    // the unsaved changes in the link still open
    if (!shared) throw error;
    notice = `The saved grid didn't load (${
      (error as Error).message
    }); this is the link's copy.`;
  }
  const saved = grid
    ? {
        id: grid.id,
        owner: grid.owned ? account?.userId ?? null : null,
        spec: grid.spec,
        shared: grid.shared,
      }
    : null;
  let spec = shared ? await decodeSpec(shared) : grid!.spec;
  // the link's unsaved changes kept the title of that time: a rename made
  // since (from the list of grids) still applies, unless the title itself
  // was among the changes
  if (shared && grid && spec.title === grid.storedTitle) {
    spec = { ...spec, title: grid.name };
  }
  // a link too long for its pasted rows left them out: the saved grid has them
  if (
    saved &&
    spec.data.kind === 'inline' &&
    spec.data.omitted &&
    saved.spec.data.kind === 'inline'
  ) {
    spec = { ...spec, data: saved.spec.data };
  }
  return { spec, saved, notice };
}

/**
 * The grid in the URL, read once on load. A saved grid waits for the account,
 * which tells whether the visitor owns it.
 */
function useInitialSpec(account: Account | null) {
  const [state, setState] = React.useState<
    | { status: 'reading' }
    | { status: 'none' }
    | { status: 'error'; message: string }
    | { status: 'ready'; located: Located | Unavailable }
  >({ status: 'reading' });
  const started = React.useRef(false);
  const accountLoaded = !account || account.isLoaded;
  React.useEffect(() => {
    if (started.current) return;
    const needsAccount = new URLSearchParams(window.location.search).has('g');
    if (needsAccount && !accountLoaded) return;
    started.current = true;
    readLocation(account).then(
      (located) =>
        setState(located ? { status: 'ready', located } : { status: 'none' }),
      (error: Error) => setState({ status: 'error', message: error.message }),
    );
  }, [account, accountLoaded]);
  return state;
}

/**
 * Whether the address is this grid's to write. Back can come between a save
 * and the effect that keeps the address in step: it is another grid's by then,
 * and writing over it would undo the Back.
 */
function addressIsFor(saved: Saved | null) {
  const id = new URLSearchParams(window.location.search).get('g');
  return !saved || !id || id === saved.id;
}

/**
 * Keeps the address in step with the grid, without adding history entries:
 * `?g=<id>` for a saved grid as saved, `?s=…` for anything else (with the
 * `g` of the saved grid it came from). With no spec (the start screen, or a
 * link still being read) the address stays as it is: New clears it itself.
 *
 * The link to share is the saved grid's short link while it is unchanged,
 * otherwise the `?s=` link alone.
 */
function useShareLink(spec: GridSpec | null, saved: Saved | null) {
  const [link, setLink] = React.useState<{
    /** the spec the link is for */
    spec: GridSpec;
    url: string;
    rowsOmitted: boolean;
  } | null>(null);
  React.useEffect(() => {
    if (!spec || !addressIsFor(saved)) return;
    const { pathname } = window.location;
    if (saved && !isChanged(spec, saved.spec)) {
      window.history.replaceState(null, '', `${pathname}?g=${saved.id}`);
      setLink({ spec, url: savedGridUrl(saved.id), rowsOmitted: false });
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      encodeSpec(spec).then((encoded) => {
        if (cancelled || !addressIsFor(saved)) return;
        const query = `s=${encoded.value}`;
        window.history.replaceState(
          null,
          '',
          `${pathname}?${saved ? `g=${saved.id}&` : ''}${query}`,
        );
        setLink({
          spec,
          url: `${window.location.origin}${pathname}?${query}`,
          rowsOmitted: encoded.rowsOmitted,
        });
      });
    }, 300);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [spec, saved]);
  return link;
}

/**
 * Calls `onFollow` for a click on a link to this page itself: the site
 * header's "Studio". The router would only change the address, and the open
 * grid would stay. Clicks that open a new tab or window are left alone.
 */
function useLinksToThisPage(onFollow: () => void) {
  const follow = React.useRef(onFollow);
  follow.current = onFollow;
  React.useEffect(() => {
    const path = (pathname: string) => pathname.replace(/\/+$/, '');
    const onClick = (event: MouseEvent) => {
      if (
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey
      ) {
        return;
      }
      const link =
        event.target instanceof Element ? event.target.closest('a') : null;
      if (
        !link?.href ||
        (link.target && link.target !== '_self') ||
        link.origin !== window.location.origin ||
        path(link.pathname) !== path(window.location.pathname) ||
        link.search ||
        link.hash
      ) {
        return;
      }
      // the router's links leave a click alone that is already handled: this
      // runs before them (the capture phase)
      event.preventDefault();
      follow.current();
    };
    window.addEventListener('click', onClick, true);
    return () => window.removeEventListener('click', onClick, true);
  }, []);
}

/** the link to a spec, for a copy made before useShareLink caught up */
async function shareUrlOf(spec: GridSpec) {
  const encoded = await encodeSpec(spec);
  return `${window.location.origin}${window.location.pathname}?s=${encoded.value}`;
}

function Start(props: {
  framework: Framework;
  onFramework: (framework: Framework) => void;
  onData: (choice: DataChoice) => void;
  onOpenSaved: (id: string) => void;
  error?: string;
}) {
  const account = useAccount();
  // under "Your grids", the steps get a heading of their own
  const hasGrids =
    SAVING_AVAILABLE && !!account?.isLoaded && account.isSignedIn;
  const StepHeading = hasGrids ? 'h3' : 'h2';
  return (
    <div className="studio-start">
      <header className="studio-start__head">
        <p className="studio-kicker">Infinite Table Studio</p>
        <h1>Design a data grid, then take the code.</h1>
        <p className="studio-start__lead">
          Pick a framework and some data. Set up the columns, sorting, grouping,
          selection and the theme on a live grid, and export a component for
          React, Vue or Angular. Everything runs in your browser.
        </p>
      </header>
      {props.error ? <p className="studio-error">{props.error}</p> : null}
      <SavedGrids onOpen={props.onOpenSaved} />
      {hasGrids ? <h2 className="studio-start__new">New grid</h2> : null}
      <ol className="studio-start__steps">
        <li>
          <StepHeading>
            <span>1</span> Framework
          </StepHeading>
          <div className="studio-frameworks">
            {FRAMEWORKS.map((framework) => (
              <button
                key={framework.id}
                type="button"
                className="studio-framework"
                aria-pressed={props.framework === framework.id}
                onClick={() => props.onFramework(framework.id)}
              >
                <FrameworkLogo framework={framework.id} />
                {framework.label}
              </button>
            ))}
          </div>
        </li>
        <li>
          <StepHeading>
            <span>2</span> Data
          </StepHeading>
          <DataPicker onPick={props.onData} />
        </li>
      </ol>
    </div>
  );
}

/**
 * A saved grid's link that doesn't open for the visitor. The API answers a
 * private grid of someone else like a deleted one, so the text covers both.
 * Its owner opens it after signing in (Studio tries the link again).
 */
function PrivateGrid(props: { onNew: () => void }) {
  const account = useAccount();
  const signedIn = !!account?.isLoaded && account.isSignedIn;
  return (
    <div className="studio-start studio-private">
      <header className="studio-start__head">
        <p className="studio-kicker">Infinite Table Studio</p>
        <h1>This grid is private</h1>
        <p className="studio-start__lead">
          {signedIn
            ? 'It isn’t one of your grids. Only its owner can open it, until they share it. It may also have been deleted.'
            : account
            ? 'Only its owner can open it, until they share it. If it’s yours, sign in to open it. It may also have been deleted.'
            : 'Only its owner can open it, until they share it. It may also have been deleted.'}
        </p>
      </header>
      <div className="studio-private__actions">
        {account && !signedIn ? (
          <button
            type="button"
            className="studio-button studio-button--primary"
            disabled={!account.isLoaded}
            onClick={() => account.openSignIn()}
          >
            Sign in
          </button>
        ) : null}
        <button type="button" className="studio-button" onClick={props.onNew}>
          Start a new grid
        </button>
      </div>
    </div>
  );
}

function DataPanel(props: {
  spec: GridSpec;
  onChange: (spec: GridSpec) => void;
  onData: (choice: DataChoice) => void;
}) {
  const { spec } = props;
  const { data } = spec;
  return (
    <div className="studio-stack">
      <Section title="In use">
        {data.kind === 'tdgp' ? (
          <>
            <p>
              <b>{data.title ?? data.dataset}</b> <code>{data.dataset}</code>
              <br />
              <span className="studio-muted">from {data.url}</span>
            </p>
            <Field
              label="Rows to load"
              hint="The grid holds them all and sorts, filters and groups in the browser."
            >
              <Select
                value={String(data.limit)}
                options={LIMITS.map((limit) => ({
                  id: String(limit),
                  label: limit.toLocaleString(),
                }))}
                onChange={(limit) =>
                  props.onChange({
                    ...spec,
                    data: { ...data, limit: Number(limit) },
                  })
                }
              />
            </Field>
          </>
        ) : (
          <p>
            <b>{data.name}</b>: {data.rows.length.toLocaleString()} rows,{' '}
            {spec.columns.length} columns
            {data.omitted ? (
              <span className="studio-warning">
                The link this grid came from left the rows out. Paste the data
                again to see it.
              </span>
            ) : null}
          </p>
        )}
      </Section>
      <Section title="Other data">
        <p className="studio-muted">
          Changing the data starts the columns and features over. The theme
          stays.
        </p>
        <DataPicker
          compact
          current={data.kind === 'tdgp' ? data.dataset : undefined}
          onPick={props.onData}
        />
      </Section>
    </div>
  );
}

export function Studio(props: {
  /** the preview pages of the frameworks that don't run in this one */
  frames?: FrameRuntimes;
  /** the published package versions, for the sandboxes Export opens */
  sandboxVersions?: SandboxVersions;
}) {
  const account = useAccount();
  const initial = useInitialSpec(account);
  const siteMode = useSiteMode();
  const [preferredFramework] = useFrameworkPreference(docsFrameworks);
  const [framework, setFramework] = React.useState<Framework>('react');
  const [spec, setSpecState] = React.useState<GridSpec | null>(null);
  const [tab, setTab] = React.useState<Tab>('columns');
  const [showCode, setShowCode] = React.useState(true);
  const [frameElement, setFrameElement] = React.useState<HTMLElement | null>(
    null,
  );
  // the grid inside the Vue or Angular preview page
  const [frameGrid, setFrameGrid] = React.useState<HTMLElement | null>(null);
  const [notice, setNotice] = React.useState<string | null>(null);
  const [saved, setSaved] = React.useState<Saved | null>(null);
  const [loadError, setLoadError] = React.useState<string | null>(null);
  const hintId = React.useId();
  const [saving, setSaving] = React.useState(false);
  // the name asked before a grid is saved for the first time, or "Save as"
  const [namePrompt, setNamePrompt] = React.useState<NamePromptState | null>(
    null,
  );
  const [promptError, setPromptError] = React.useState<string | null>(null);
  // where the visitor was going when asked about unsaved changes
  const [leaving, setLeaving] = React.useState<{ go: () => void } | null>(null);
  // what happens once the save that the visitor chose there is done
  const afterSave = React.useRef<(() => void) | null>(null);
  // one save at a time; and a save only applies to the grid it started on
  const savingNow = React.useRef(false);
  // the message of a failed save, taken down by the next one that works
  const saveFailure = React.useRef<string | null>(null);
  const opening = React.useRef(0);
  // the name panel as it is now, for code that runs after an await
  const promptOpen = React.useRef(false);
  promptOpen.current = !!namePrompt;
  // a grid is being read for the address: the address is not rewritten
  const [locating, setLocating] = React.useState(false);
  // the grid as it was opened or started: an untouched grid that was never
  // saved can be left without a question
  const baseline = React.useRef<GridSpec | null>(null);
  // counts the times the visitor went to another grid or to the start screen
  const generation = React.useRef(0);
  // the address the page was opened with is still being read
  const [reading, setReading] = React.useState(true);
  // the id of a saved grid whose link didn't open: private, or deleted
  const [unavailable, setUnavailable] = React.useState<string | null>(null);
  // the Shared switch is changing the open grid's sharing
  const [sharingBusy, setSharingBusy] = React.useState(false);

  // a framework chosen in the docs is the default here
  React.useEffect(() => {
    if (isFramework(preferredFramework)) setFramework(preferredFramework);
  }, [preferredFramework]);

  const show = React.useCallback((found: Located | Unavailable | null) => {
    const located = found && 'spec' in found ? found : null;
    opening.current++;
    baseline.current = located?.spec ?? null;
    setSpecState(located?.spec ?? null);
    setSaved(located?.saved ?? null);
    setNotice(located?.notice ?? null);
    setUnavailable(found && 'unavailable' in found ? found.unavailable : null);
    if (located) setFramework(located.spec.framework);
    // nothing asked about the previous grid outlives it
    afterSave.current = null;
    setNamePrompt(null);
    setPromptError(null);
    setLeaving(null);
    setLocating(false);
    setReading(false);
  }, []);

  React.useEffect(() => {
    // not when the visitor went elsewhere in the meantime
    if (initial.status === 'reading' || generation.current) return;
    if (initial.status === 'error') setLoadError(initial.message);
    show(initial.status === 'ready' ? initial.located : null);
  }, [initial, show]);

  // whether the open saved grid is the visitor's, after a sign-in. It keeps
  // the account that owns it, so signing out or into another account makes
  // it someone else's at once: for a private grid, anyone else only gets a
  // 404 here
  const userId = account?.userId;
  const savedId = saved?.id;
  React.useEffect(() => {
    if (!savedId || !account?.isLoaded) return;
    let cancelled = false;
    const reader = account.userId;
    getGrid(savedId, account).then(
      (grid) =>
        !cancelled &&
        setSaved((current) =>
          current?.id === grid.id
            ? {
                ...current,
                owner: grid.owned ? reader : null,
                shared: grid.shared,
              }
            : current,
        ),
      () => {},
    );
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, savedId]);

  React.useEffect(() => {
    if (window.matchMedia('(max-width: 1180px)').matches) setShowCode(false);
  }, []);

  const setSpec = React.useCallback(
    (next: GridSpec) => setSpecState(normalizeSpec(next)),
    [],
  );
  // while another grid is being read, the address already points at it
  const shareLink = useShareLink(locating ? null : spec, saved);

  /**
   * Shows the grid the address points at (after Back / Forward, or an Open).
   * Only the latest one applies: an earlier, slower load would show a grid
   * the address no longer points at.
   */
  const followLocation = React.useCallback(() => {
    const current = ++generation.current;
    setLoadError(null);
    setLocating(true);
    readLocation(account).then(
      (located) => current === generation.current && show(located),
      (error: Error) => {
        if (current !== generation.current) return;
        show(null);
        setLoadError(error.message);
      },
    );
  }, [account, show]);

  // Back from a new grid returns to the previous one (New pushed a history
  // entry for it), Forward to the start screen again
  React.useEffect(() => {
    window.addEventListener('popstate', followLocation);
    return () => window.removeEventListener('popstate', followLocation);
  }, [followLocation]);

  // a private grid opens for its owner: the link is tried again when the
  // visitor signs in (or switches accounts) on its "private" screen
  const userWhenUnavailable = React.useRef(userId);
  React.useEffect(() => {
    const before = userWhenUnavailable.current;
    userWhenUnavailable.current = userId;
    if (unavailable && userId && userId !== before) followLocation();
  }, [unavailable, userId, followLocation]);

  const openSaved = (id: string) => {
    window.history.pushState(null, '', `${window.location.pathname}?g=${id}`);
    followLocation();
  };
  const openStart = () => {
    // a grid still being read (picked in the menu a moment ago) is dropped
    generation.current++;
    window.history.pushState(null, '', window.location.pathname);
    setLoadError(null);
    show(null);
  };

  const signedIn = !!account?.isLoaded && account.isSignedIn;
  // the account that owns the open grid is the one signed in now
  const owned = signedIn && !!saved?.owner && saved.owner === userId;
  // an unsaved grid, or someone else's, always has something to save
  const changed = !!spec && (!owned || isChanged(spec, saved!.spec));

  /**
   * Saves the grid: an update of the visitor's saved grid, or a new grid
   * (the first save, a copy of someone else's, "Save as"). The name is also
   * the grid's title.
   */
  const persist = async (name: string | null, asNew: boolean) => {
    if (!account || !spec || savingNow.current) return;
    savingNow.current = true;
    const openedAs = opening.current;
    setSaving(true);
    setPromptError(null);
    try {
      const title = (name ?? spec.title).trim() || 'My grid';
      const next =
        title === spec.title ? spec : normalizeSpec({ ...spec, title });
      // a new grid starts private; an update keeps the grid's sharing
      const stored =
        owned && !asNew
          ? await updateGrid(account, saved!.id, { name: title, spec: next })
          : await createGrid(account, title, next);
      const { id } = stored;
      // the visitor left this grid while it was being saved: it is saved,
      // and nothing here belongs on the screen they are on now
      if (opening.current !== openedAs) return;

      if (saved && (asNew || !owned)) {
        // "Save as" and a copy of someone else's grid: Back returns to the
        // grid this one was made from
        const { pathname } = window.location;
        window.history.replaceState(null, '', `${pathname}?g=${saved.id}`);
        window.history.pushState(null, '', `${pathname}?g=${id}`);
      }
      setSaved({
        id,
        owner: account.userId,
        spec: next,
        shared: stored.shared,
      });
      // what was saved is `next`. Edits made while the request ran stay on
      // screen, as unsaved changes; the name just given is their title too
      setSpecState((current) => {
        if (!current || current === spec) return next;
        return current.title === spec.title && title !== current.title
          ? normalizeSpec({ ...current, title })
          : current;
      });
      baseline.current = next;
      setNamePrompt(null);
      const failure = saveFailure.current;
      saveFailure.current = null;
      if (failure) {
        setNotice((shown) => (shown === failure ? null : shown));
      }
      const then = afterSave.current;
      afterSave.current = null;
      if (then) {
        // Back from where the visitor goes next returns to the saved grid
        window.history.replaceState(
          null,
          '',
          `${window.location.pathname}?g=${id}`,
        );
        then();
      }
    } catch (error) {
      if (opening.current !== openedAs) return;
      const message = (error as Error).message;
      if (promptOpen.current) {
        // next to the name: Save there tries again, and still goes on to
        // where the visitor was heading
        setPromptError(message);
      } else {
        // above the preview; the visitor stays, so nothing is pending
        afterSave.current = null;
        saveFailure.current = message;
        setNotice(message);
      }
    } finally {
      savingNow.current = false;
      setSaving(false);
    }
  };

  const save = (asNew = false) => {
    if (!account?.isLoaded || !spec) return;
    // a save is on its way: it will do what was asked for after it
    if (savingNow.current) return;
    if (!account.isSignedIn) {
      afterSave.current = null;
      account.openSignIn();
      return;
    }
    if (owned && !asNew) {
      void persist(null, false);
      return;
    }
    setPromptError(null);
    setNamePrompt({
      reason: asNew ? 'save-as' : saved ? 'copy' : 'first',
      initial: asNew
        ? `${spec.title.trim() || 'My grid'} (copy)`
        : spec.title.trim() || 'My grid',
    });
  };

  /**
   * Shares the visitor's open saved grid, or makes it private again. Rejects
   * with the reason it didn't change.
   */
  const changeShared = async (shared: boolean) => {
    if (!account || !saved || !owned) {
      throw new Error('Only the owner of a grid can share it.');
    }
    const { id } = saved;
    setSharingBusy(true);
    try {
      const grid = await setGridShared(account, id, shared);
      setSaved((current) =>
        current?.id === id ? { ...current, shared: grid.shared } : current,
      );
    } finally {
      setSharingBusy(false);
    }
  };

  const cancelNamePrompt = React.useCallback(() => {
    afterSave.current = null;
    setNamePrompt(null);
    setPromptError(null);
  }, []);

  /**
   * Leaves the open grid for another one or for the start screen. A signed-in
   * visitor is asked first when the grid has unsaved changes.
   */
  const leave = (go: () => void) => {
    // a saved grid: its changes since the save. A grid never saved: its
    // changes since it was opened or started
    const reference = saved?.spec ?? baseline.current;
    const unsaved =
      !!spec &&
      signedIn &&
      SAVING_AVAILABLE &&
      (savingNow.current || !reference || isChanged(spec, reference));
    if (unsaved) {
      setNamePrompt(null);
      setLeaving({ go });
    } else {
      go();
    }
  };

  useLinksToThisPage(() => {
    // already on the start screen
    if (!spec && !window.location.search) return;
    if (
      !signedIn &&
      !saved &&
      shareLink?.rowsOmitted &&
      !window.confirm(
        'Leave this grid? Your browser history keeps its columns and settings, but not the pasted rows: they are too many for a link.',
      )
    ) {
      return;
    }
    leave(() => {
      openStart();
      window.scrollTo(0, 0);
    });
  });

  React.useEffect(() => {
    document.title = spec
      ? `${spec.title} · Infinite Table Studio`
      : 'Infinite Table Studio';
  }, [spec?.title]);

  const pickData = (choice: DataChoice) => {
    const theme = spec?.theme ?? {
      name: 'default',
      mode: siteMode,
      density: 'comfortable' as const,
      vars: {},
    };
    const fw = spec?.framework ?? framework;
    // new data for a saved grid: the grid keeps its name
    const withTitle = (fresh: GridSpec) =>
      normalizeSpec(saved && spec ? { ...fresh, title: spec.title } : fresh);
    let fresh: GridSpec;
    if (choice.kind === 'tdgp') {
      fresh = withTitle(
        specFromDataset({
          framework: fw,
          serverUrl: choice.serverUrl,
          dataset: choice.dataset,
          theme,
        }),
      );
      setNotice(null);
    } else {
      const result = specFromRows({
        framework: fw,
        name: choice.name,
        rows: choice.rows,
        theme,
      });
      fresh = withTitle(result.spec);
      setNotice(
        result.addedRowId
          ? `No column has a unique value in every row, so each row got a ${result.addedRowId} to use as the primary key.`
          : null,
      );
    }
    // a grid started from the start screen: untouched until it is edited
    if (!spec) baseline.current = fresh;
    setSpecState(fresh);
    setTab('columns');
  };

  const project = React.useMemo(
    () => (spec ? generateProject(spec) : null),
    [spec],
  );
  // Vue and Angular run the generated code in a page of their own, which
  // loads its data itself; React renders the spec here, from these rows
  const frame = spec ? props.frames?.[spec.framework] : undefined;
  const rows = useSpecRows(frame || !spec ? PLACEHOLDER_SPEC : spec);
  const previewElement = frame ? frameGrid : frameElement;

  if (reading) {
    return <div className="studio studio--loading" />;
  }

  if (unavailable && !spec) {
    return (
      <div className="studio">
        <PrivateGrid onNew={openStart} />
      </div>
    );
  }

  if (!spec || !project) {
    return (
      <div className="studio">
        <Start
          framework={framework}
          onFramework={setFramework}
          onData={pickData}
          onOpenSaved={openSaved}
          error={loadError ?? undefined}
        />
      </div>
    );
  }

  // the visitor's own saved grid, shown as saved: its link is the short one,
  // which opens only for the visitor while the grid is private
  const ownSaved = signedIn && owned && !!saved;
  const privateLink =
    ownSaved && !saved!.shared && !isChanged(spec, saved!.spec);

  const panel =
    tab === 'data' ? (
      <DataPanel spec={spec} onChange={setSpec} onData={pickData} />
    ) : tab === 'columns' ? (
      <ColumnsPanel spec={spec} onChange={setSpec} />
    ) : tab === 'features' ? (
      <FeaturesPanel spec={spec} onChange={setSpec} />
    ) : tab === 'theme' ? (
      <ThemePanel
        spec={spec}
        onChange={setSpec}
        previewElement={previewElement}
      />
    ) : (
      <ExportPanel
        spec={spec}
        project={project}
        shareUrl={shareLink?.spec === spec ? shareLink.url : null}
        rowsOmitted={shareLink?.rowsOmitted ?? false}
        privateLink={privateLink}
        onShare={() => changeShared(true)}
        sandboxVersions={props.sandboxVersions}
      />
    );

  // under the name: what can be done with the grid, as it is now
  const hint =
    !account || !SAVING_AVAILABLE || !account.isLoaded
      ? null
      : !signedIn
      ? 'Sign in to save this grid and reopen it later'
      : saved && !owned
      ? 'A shared grid: save a copy to keep your changes'
      : !saved
      ? 'Name it and save it, or open another grid'
      : changed
      ? 'Unsaved changes: save, or save as a new grid'
      : 'Rename it, switch grids, or save as a new one';

  return (
    <div
      className={`studio ${
        account && SAVING_AVAILABLE ? 'studio--accounts' : ''
      }`}
    >
      <div className="studio-bar">
        <span className="studio-kicker">Studio</span>
        {/* the grid: its name, the saved ones, and saving it */}
        <div className="studio-bar__grid">
          <div className="studio-bar__row">
            <span className="studio-bar__name">
              <input
                className="studio-input studio-bar__title"
                value={spec.title}
                aria-label="Grid name"
                aria-describedby={hint ? hintId : undefined}
                onChange={(event) =>
                  setSpec({ ...spec, title: event.target.value })
                }
              />
              <GridsMenu
                currentId={saved?.id ?? null}
                onOpen={(id) => leave(() => openSaved(id))}
                onNew={() => leave(openStart)}
                onManage={() => leave(openStart)}
              />
            </span>
            {account && SAVING_AVAILABLE ? (
              <SaveControls
                owned={owned}
                foreign={!!saved && !owned}
                changed={changed}
                signedIn={signedIn}
                saving={saving}
                prompt={namePrompt}
                promptError={promptError}
                onSave={() => save()}
                onSaveAs={() => save(true)}
                onSubmitName={(name) => void persist(name, true)}
                onCancelName={cancelNamePrompt}
              />
            ) : null}
          </div>
          {hint ? (
            <p id={hintId} className="studio-bar__hint" title={hint}>
              {hint}
            </p>
          ) : null}
        </div>
        <Segmented
          label="Framework"
          value={spec.framework}
          options={FRAMEWORKS}
          onChange={(fw) => {
            setFramework(fw);
            setSpec({ ...spec, framework: fw });
          }}
        />
        <span className="studio-grow" />
        <button
          type="button"
          className="studio-button"
          aria-pressed={showCode}
          onClick={() => setShowCode(!showCode)}
        >
          {'</>'} Code
        </button>
        {ownSaved ? (
          <SharedSwitch
            shared={saved!.shared}
            busy={sharingBusy || saving}
            onChange={(shared) => {
              changeShared(shared).catch((error: Error) =>
                setNotice(
                  `${
                    shared
                      ? 'The grid wasn’t shared'
                      : 'The grid is still shared'
                  }: ${error.message}`,
                ),
              );
            }}
          />
        ) : null}
        <CopyLink
          // one button in the accent color: Save, or this one without accounts
          className={
            account && SAVING_AVAILABLE ? undefined : 'studio-button--primary'
          }
          link={() =>
            saved && !isChanged(spec, saved.spec)
              ? savedGridUrl(saved.id)
              : shareLink?.spec === spec
              ? shareLink.url
              : shareUrlOf(spec)
          }
          privateGrid={privateLink}
          onShare={() => changeShared(true)}
          label="Copy link"
          align="end"
        />
        {/* signed in, New grid is in the menu next to the name */}
        {account &&
        SAVING_AVAILABLE &&
        (signedIn || !account.isLoaded) ? null : (
          <button
            type="button"
            className="studio-button"
            onClick={() => {
              if (
                window.confirm(
                  'Start a new grid? This one stays in your browser history.',
                )
              ) {
                openStart();
              }
            }}
          >
            New
          </button>
        )}
      </div>

      <div className={`studio-main ${showCode ? 'studio-main--code' : ''}`}>
        <aside className="studio-side">
          <nav className="studio-steps" aria-label="Studio panels">
            {TABS.map((item) => (
              <button
                key={item.id}
                type="button"
                aria-current={tab === item.id}
                onClick={() => setTab(item.id)}
              >
                {item.label}
              </button>
            ))}
          </nav>
          <div className="studio-side__body">{panel}</div>
        </aside>

        <section className="studio-preview" aria-label="Preview">
          {notice ? (
            <p className="studio-notice">
              {notice}
              <button
                type="button"
                aria-label="Dismiss"
                onClick={() => setNotice(null)}
              >
                ×
              </button>
            </p>
          ) : null}
          <div className="studio-preview__frame" ref={setFrameElement}>
            {frame ? (
              <FramePreview
                key={spec.framework}
                framework={spec.framework}
                runtime={frame}
                project={project}
                mode={spec.theme.mode}
                onGridElement={setFrameGrid}
              />
            ) : rows.status === 'ready' ? (
              <GridPreview spec={spec} rows={rows.rows} />
            ) : rows.status === 'error' ? (
              <p className="studio-error">{rows.message}</p>
            ) : (
              <p className="studio-muted studio-preview__loading">
                Loading the data…
              </p>
            )}
          </div>
        </section>

        {showCode ? (
          <aside className="studio-code-panel" aria-label="Generated code">
            <CodeView project={project} framework={spec.framework} />
          </aside>
        ) : null}
      </div>

      <LeaveDialog
        open={!!leaving}
        title={spec.title}
        owned={owned}
        rowsOmitted={shareLink?.rowsOmitted ?? false}
        onCancel={() => setLeaving(null)}
        onDiscard={() => {
          const go = leaving?.go;
          setLeaving(null);
          go?.();
        }}
        onSave={() => {
          const go = leaving?.go;
          setLeaving(null);
          afterSave.current = go ?? null;
          save();
        }}
      />
    </div>
  );
}

/** what the rows hook reads before there is a spec */
const PLACEHOLDER_SPEC: GridSpec = emptySpec();

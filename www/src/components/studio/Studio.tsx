'use client';

/*
 * Infinite Table Studio (/studio): choose a framework and some data, then
 * configure the columns, the features and the theme on a live grid, and
 * export the code. The whole configuration is a GridSpec (spec.ts), kept in
 * the URL (share.ts) so any state can be shared as a link.
 *
 * Signed-in visitors can also save grids (saved.ts): a saved grid opens at
 * `?g=<id>`, and `?g=<id>&s=…` while it has unsaved changes.
 */

import { useFrameworkPreference } from '@thedatagrid/docs-kit/frameworks/react';
import * as React from 'react';

import { type Account, useAccount } from '@www/components/auth/account';
import { useSiteMode } from '@www/components/home/demos/shared';
import { FrameworkLogo } from '@www/components/home/FrameworkLogo';
import { docsFrameworks } from '@www/utils/docsFrameworks';

import { generateProject } from './codegen/frameworks';
import { ColumnsPanel } from './ColumnsPanel';
import { CopyButton, Field, Section, Segmented, Select } from './controls';
import { type DataChoice, DataPicker } from './DataPicker';
import { CodeView, ExportPanel } from './ExportPanel';
import { FeaturesPanel } from './FeaturesPanel';
import { FramePreview, type FrameRuntimes } from './FramePreview';
import type { SandboxVersions } from './sandbox';
import { GridPreview, useSpecRows } from './runtime';
import {
  createGrid,
  getGrid,
  isChanged,
  SAVING_AVAILABLE,
  savedGridUrl,
  updateGrid,
} from './saved';
import { SavedGrids } from './SavedGrids';
import { decodeSpec, encodeSpec } from './share';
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
  /** whether the visitor saved it: Save updates it, or saves a copy */
  owned: boolean;
  /** the spec as last saved */
  spec: GridSpec;
};

type Located = { spec: GridSpec; saved: Saved | null; notice?: string };

/** the grid the address points at: `?s=` (a share link), `?g=` (a saved grid) or both */
async function readLocation(account: Account | null): Promise<Located | null> {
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
    // the unsaved changes in the link still open
    if (!shared) throw error;
    notice = `The saved grid didn't load (${
      (error as Error).message
    }); this is the link's copy.`;
  }
  const saved = grid
    ? { id: grid.id, owned: grid.owned, spec: grid.spec }
    : null;
  let spec = shared ? await decodeSpec(shared) : grid!.spec;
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
    | ({ status: 'ready' } & Located)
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
        setState(
          located ? { status: 'ready', ...located } : { status: 'none' },
        ),
      (error: Error) => setState({ status: 'error', message: error.message }),
    );
  }, [account, accountLoaded]);
  return state;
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
    if (!spec) return;
    const { pathname } = window.location;
    if (saved && !isChanged(spec, saved.spec)) {
      window.history.replaceState(null, '', `${pathname}?g=${saved.id}`);
      setLink({ spec, url: savedGridUrl(saved.id), rowsOmitted: false });
      return;
    }
    let cancelled = false;
    const timer = window.setTimeout(() => {
      encodeSpec(spec).then((encoded) => {
        if (cancelled) return;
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

/** Save: a new grid in the visitor's account, or the saved grid's update */
function SaveButton(props: {
  spec: GridSpec;
  saved: Saved | null;
  onSaved: (saved: Saved) => void;
  onError: (message: string) => void;
}) {
  const account = useAccount();
  const [saving, setSaving] = React.useState(false);
  if (!account || !SAVING_AVAILABLE) return null;
  const { spec, saved } = props;
  const owned = !!saved?.owned;
  const changed = !owned || isChanged(spec, saved!.spec);

  const save = async () => {
    if (!account.isLoaded) return;
    if (!account.isSignedIn) {
      account.openSignIn();
      return;
    }
    setSaving(true);
    try {
      const name = spec.title.trim() || 'My grid';
      if (owned) {
        await updateGrid(account, saved!.id, { name, spec });
        props.onSaved({ id: saved!.id, owned: true, spec });
      } else {
        const grid = await createGrid(account, name, spec);
        props.onSaved({ id: grid.id, owned: true, spec });
      }
    } catch (error) {
      props.onError((error as Error).message);
    } finally {
      setSaving(false);
    }
  };

  return (
    <button
      type="button"
      className="studio-button"
      disabled={saving || !changed}
      title={
        !account.isSignedIn
          ? 'Sign in to save this grid to your account'
          : saved && !owned
          ? 'Save a copy of this grid to your account'
          : undefined
      }
      onClick={save}
    >
      {saving
        ? 'Saving…'
        : !changed
        ? 'Saved'
        : saved && !owned
        ? 'Save a copy'
        : 'Save'}
    </button>
  );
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
      <ol className="studio-start__steps">
        <li>
          <h2>
            <span>1</span> Framework
          </h2>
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
          <h2>
            <span>2</span> Data
          </h2>
          <DataPicker onPick={props.onData} />
        </li>
      </ol>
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

  // a framework chosen in the docs is the default here
  React.useEffect(() => {
    if (isFramework(preferredFramework)) setFramework(preferredFramework);
  }, [preferredFramework]);

  const show = React.useCallback((located: Located | null) => {
    setSpecState(located?.spec ?? null);
    setSaved(located?.saved ?? null);
    setNotice(located?.notice ?? null);
    if (located) setFramework(located.spec.framework);
  }, []);

  React.useEffect(() => {
    if (initial.status === 'ready') show(initial);
  }, [initial, show]);

  // signing in or out changes who owns the open saved grid
  const userId = account?.userId;
  const savedId = saved?.id;
  React.useEffect(() => {
    if (!savedId || !account?.isLoaded) return;
    let cancelled = false;
    getGrid(savedId, account).then(
      (grid) =>
        !cancelled &&
        setSaved((current) =>
          current?.id === grid.id ? { ...current, owned: grid.owned } : current,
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
  const shareLink = useShareLink(spec, saved);

  /**
   * Shows the grid the address points at (after Back / Forward, or an Open).
   * Only the latest one applies: an earlier, slower load would show a grid
   * the address no longer points at.
   */
  const generation = React.useRef(0);
  const followLocation = React.useCallback(() => {
    const current = ++generation.current;
    setLoadError(null);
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

  const openSaved = (id: string) => {
    window.history.pushState(null, '', `${window.location.pathname}?g=${id}`);
    followLocation();
  };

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
    if (choice.kind === 'tdgp') {
      setSpec(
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
      setSpec(result.spec);
      setNotice(
        result.addedRowId
          ? `No column has a unique value in every row, so each row got a ${result.addedRowId} to use as the primary key.`
          : null,
      );
    }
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

  if (initial.status === 'reading') {
    return <div className="studio studio--loading" />;
  }

  if (!spec || !project) {
    return (
      <div className="studio">
        <Start
          framework={framework}
          onFramework={setFramework}
          onData={pickData}
          onOpenSaved={openSaved}
          error={
            loadError ??
            (initial.status === 'error' ? initial.message : undefined)
          }
        />
      </div>
    );
  }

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
        sandboxVersions={props.sandboxVersions}
      />
    );

  return (
    <div className="studio">
      <div className="studio-bar">
        <span className="studio-kicker">Studio</span>
        <input
          className="studio-input studio-bar__title"
          value={spec.title}
          aria-label="Grid name"
          onChange={(event) => setSpec({ ...spec, title: event.target.value })}
        />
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
        <SaveButton
          spec={spec}
          saved={saved}
          onSaved={setSaved}
          onError={setNotice}
        />
        <CopyButton
          className="studio-button--primary"
          text={() =>
            saved && !isChanged(spec, saved.spec)
              ? savedGridUrl(saved.id)
              : shareLink?.spec === spec
              ? shareLink.url
              : shareUrlOf(spec)
          }
          label="Copy link"
        />
        <button
          type="button"
          className="studio-button"
          onClick={() => {
            if (
              window.confirm(
                'Start a new grid? This one stays in your browser history.',
              )
            ) {
              window.history.pushState(null, '', window.location.pathname);
              show(null);
            }
          }}
        >
          New
        </button>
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
    </div>
  );
}

/** what the rows hook reads before there is a spec */
const PLACEHOLDER_SPEC: GridSpec = emptySpec();

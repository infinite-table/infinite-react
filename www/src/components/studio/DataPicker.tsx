'use client';

/*
 * Choosing the data of a grid: a dataset of the public TDGP server, a dataset
 * of another TDGP server, or pasted / dropped CSV and JSON. Used by the start
 * screen and by the Data panel.
 */

import * as React from 'react';

import { parsePasted } from './infer';
import { featuredFirst, readFile, useCatalog } from './sources';
import { DEFAULT_TDGP_URL } from './spec';
import type { TdgpDataset } from './tdgp';

export type DataChoice =
  | { kind: 'tdgp'; serverUrl: string; dataset: TdgpDataset }
  | { kind: 'rows'; name: string; rows: Record<string, unknown>[] };

function DatasetList(props: {
  serverUrl: string;
  current?: string;
  onPick: (choice: DataChoice) => void;
  compact?: boolean;
}) {
  const catalog = useCatalog(props.serverUrl);
  if (catalog.status === 'loading' || catalog.status === 'idle') {
    return <p className="studio-muted">Loading the datasets…</p>;
  }
  if (catalog.status === 'error') {
    return <p className="studio-error">{catalog.message}</p>;
  }
  if (!catalog.datasets.length) {
    return <p className="studio-muted">This server has no datasets.</p>;
  }
  return (
    <div
      className={`studio-datasets ${
        props.compact ? 'studio-datasets--compact' : ''
      }`}
    >
      {featuredFirst(catalog.datasets).map((dataset) => {
        const ref = `${dataset.name}@${dataset.version}`;
        return (
          <button
            key={ref}
            type="button"
            className="studio-dataset"
            aria-pressed={props.current === ref}
            onClick={() =>
              props.onPick({
                kind: 'tdgp',
                serverUrl: props.serverUrl,
                dataset,
              })
            }
          >
            <span className="studio-dataset__title">
              {dataset.title ?? dataset.name}
              <small>{dataset.fields.length} fields</small>
            </span>
            {dataset.description && !props.compact ? (
              <span className="studio-dataset__text">
                {dataset.description}
              </span>
            ) : null}
          </button>
        );
      })}
    </div>
  );
}

function PasteBox(props: { onPick: (choice: DataChoice) => void }) {
  const [text, setText] = React.useState('');
  const [error, setError] = React.useState<string | null>(null);
  const [dragging, setDragging] = React.useState(false);
  const fileInput = React.useRef<HTMLInputElement>(null);

  const use = (name: string, source: string) => {
    try {
      const rows = parsePasted(source);
      setError(null);
      props.onPick({ kind: 'rows', name, rows });
    } catch (problem) {
      setError((problem as Error).message);
    }
  };

  const useFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      use(file.name, await readFile(file));
    } catch (problem) {
      setError((problem as Error).message);
    }
  };

  return (
    <div
      className={`studio-paste ${dragging ? 'studio-paste--dragging' : ''}`}
      onDragOver={(event) => {
        event.preventDefault();
        setDragging(true);
      }}
      onDragLeave={() => setDragging(false)}
      onDrop={(event) => {
        event.preventDefault();
        setDragging(false);
        void useFile(event.dataTransfer.files[0]);
      }}
    >
      <textarea
        className="studio-input studio-paste__text"
        placeholder={
          'Paste CSV or JSON, or drop a file here\n\nid,name,price\n1,Laptop,1299\n2,Monitor,349'
        }
        value={text}
        spellCheck={false}
        onChange={(event) => setText(event.target.value)}
      />
      <div className="studio-row">
        <button
          type="button"
          className="studio-button studio-button--primary"
          disabled={!text.trim()}
          onClick={() => use('pasted data', text)}
        >
          Use this data
        </button>
        <button
          type="button"
          className="studio-button"
          onClick={() => fileInput.current?.click()}
        >
          Choose a file…
        </button>
        <input
          ref={fileInput}
          type="file"
          accept=".csv,.tsv,.txt,.json,text/csv,application/json"
          hidden
          onChange={(event) => void useFile(event.target.files?.[0])}
        />
      </div>
      {error ? <p className="studio-error">{error}</p> : null}
      <p className="studio-muted">The data stays in your browser.</p>
    </div>
  );
}

function ServerBox(props: {
  onPick: (choice: DataChoice) => void;
  initialUrl?: string;
}) {
  const [draft, setDraft] = React.useState(props.initialUrl ?? '');
  const [url, setUrl] = React.useState<string | null>(props.initialUrl || null);
  return (
    <div className="studio-server">
      <form
        className="studio-row"
        onSubmit={(event) => {
          event.preventDefault();
          if (draft.trim()) setUrl(draft.trim());
        }}
      >
        <input
          className="studio-input"
          type="url"
          placeholder="https://data.example.com"
          value={draft}
          onChange={(event) => setDraft(event.target.value)}
          aria-label="TDGP server URL"
        />
        <button
          type="submit"
          className="studio-button"
          disabled={!draft.trim()}
        >
          Connect
        </button>
      </form>
      <p className="studio-muted">
        Any server that speaks{' '}
        <a
          href="https://thedatagrid.com/protocol"
          target="_blank"
          rel="noreferrer"
        >
          TDGP
        </a>
        , THE DataGrid Protocol. It must allow requests from this site (CORS).
      </p>
      {url ? (
        <DatasetList serverUrl={url} onPick={props.onPick} compact />
      ) : null}
    </div>
  );
}

type Tab = 'samples' | 'paste' | 'server';

export function DataPicker(props: {
  onPick: (choice: DataChoice) => void;
  /** the dataset in use, as `name@version`, highlighted in the list */
  current?: string;
  compact?: boolean;
  initialTab?: Tab;
}) {
  const [tab, setTab] = React.useState<Tab>(props.initialTab ?? 'samples');
  return (
    <div className="studio-picker">
      <div className="studio-tabs" role="tablist">
        {(
          [
            ['samples', 'Sample datasets'],
            ['paste', 'Paste or upload'],
            ['server', 'TDGP server'],
          ] as const
        ).map(([id, label]) => (
          <button
            key={id}
            type="button"
            role="tab"
            aria-selected={tab === id}
            onClick={() => setTab(id)}
          >
            {label}
          </button>
        ))}
      </div>
      {tab === 'samples' ? (
        <>
          <p className="studio-muted">
            Served by <code>{DEFAULT_TDGP_URL.replace('https://', '')}</code>, a
            public TDGP server.
          </p>
          <DatasetList
            serverUrl={DEFAULT_TDGP_URL}
            current={props.current}
            onPick={props.onPick}
            compact={props.compact}
          />
        </>
      ) : tab === 'paste' ? (
        <PasteBox onPick={props.onPick} />
      ) : (
        <ServerBox onPick={props.onPick} />
      )}
    </div>
  );
}

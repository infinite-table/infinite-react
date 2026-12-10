'use client';

import * as React from 'react';

import type { GeneratedProject } from './codegen/model';
import { CopyButton, Section } from './controls';
import { highlight, languageOf } from './highlight';
import { SANDBOX_NAMES, type SandboxVersions } from './sandbox';
import { CopyLink } from './ShareControls';
import { type Framework, FRAMEWORKS, type GridSpec } from './spec';

/** the spec without pasted rows, for prompts and the JSON copy */
function specForSharing(spec: GridSpec): GridSpec {
  if (spec.data.kind !== 'inline') return spec;
  return {
    ...spec,
    data: {
      ...spec.data,
      rows: spec.data.rows.slice(0, 3),
      omitted: spec.data.rows.length > 3,
    },
  };
}

export function agentPrompt(spec: GridSpec, project: GeneratedProject) {
  const framework =
    FRAMEWORKS.find((item) => item.id === spec.framework)?.label ??
    spec.framework;
  const main = project.files[0];
  return `Add this data grid to my ${framework} app, with Infinite Table (${project.install.replace(
    'npm install ',
    '',
  )}).

I designed it in Infinite Table Studio. The GridSpec below describes it (data source, columns, features, theme), and the generated component follows. Fit the component into this project's structure and conventions, keep the grid's props as they are unless they clash with the project, and load the data from where the project gets it if that differs from the spec. Check the props against the Infinite Table docs (https://infinite-table.com/docs) for the installed version rather than from memory.

GridSpec:
\`\`\`json
${JSON.stringify(specForSharing(spec), null, 2)}
\`\`\`

Generated ${main.path}:
\`\`\`${main.language}
${main.code}\`\`\`
`;
}

/** pasted rows above this size make a sandbox too big to post */
const SANDBOX_MAX_BYTES = 1_500_000;

/**
 * "Open in CodeSandbox / StackBlitz". The module that builds the sandbox is
 * loaded with the panel, so the click itself opens the tab: browsers block a
 * new tab that opens after a wait.
 */
function SandboxButton(props: {
  spec: GridSpec;
  project: GeneratedProject;
  versions?: SandboxVersions;
}) {
  const [sandbox, setSandbox] = React.useState<
    typeof import('./sandbox') | null
  >(null);
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    import('./sandbox').then(
      (module) => !cancelled && setSandbox(module),
      () => !cancelled && setError('The sandbox code did not load.'),
    );
    return () => {
      cancelled = true;
    };
  }, []);

  const name = SANDBOX_NAMES[props.spec.framework];
  const size = props.project.files.reduce(
    (total, file) => total + file.code.length,
    0,
  );
  const tooBig = size > SANDBOX_MAX_BYTES;
  return (
    <>
      <div className="studio-row">
        <button
          type="button"
          className="studio-button studio-button--primary"
          disabled={!sandbox || tooBig}
          onClick={() => {
            try {
              setError(null);
              sandbox?.openSandbox(props.spec, props.project, props.versions);
            } catch (failure) {
              setError(
                failure instanceof Error ? failure.message : String(failure),
              );
            }
          }}
        >
          Open in {name}
        </button>
      </div>
      {tooBig ? (
        <p className="studio-warning">
          The pasted rows are too many to send to {name}. Copy the files from
          the code panel instead.
        </p>
      ) : null}
      {error ? <p className="studio-error">{error}</p> : null}
    </>
  );
}

export function ExportPanel(props: {
  spec: GridSpec;
  project: GeneratedProject;
  shareUrl: string | null;
  rowsOmitted: boolean;
  /** the link is the visitor's own private grid's: it opens only for them */
  privateLink: boolean;
  /** shares the visitor's saved grid */
  onShare: () => Promise<void>;
  /** the package versions to pin in a sandbox */
  sandboxVersions?: SandboxVersions;
}) {
  const { spec, project } = props;
  return (
    <div className="studio-stack">
      <Section title="Install">
        <div className="studio-command">
          <code>{project.install}</code>
          <CopyButton text={project.install} />
        </div>
      </Section>

      <Section title="Code">
        <p className="studio-muted">
          {project.files.length === 1
            ? 'One file'
            : `${project.files.length} files`}
          , in the code panel.
        </p>
        <ul className="studio-notes">
          {project.notes.map((note) => (
            <li key={note}>{note}</li>
          ))}
        </ul>
      </Section>

      <Section title="Run it">
        <p className="studio-muted">
          The same files as a project you can run and edit in the browser, on{' '}
          {SANDBOX_NAMES[spec.framework]}. It opens in a new tab.
        </p>
        <SandboxButton
          spec={spec}
          project={project}
          versions={props.sandboxVersions}
        />
      </Section>

      <Section title="Share">
        <p className="studio-muted">
          {props.privateLink
            ? 'This grid is private: its link opens only for you, until you share it.'
            : 'The link holds the whole configuration. Anyone with it can open and change a copy.'}
        </p>
        <div className="studio-row">
          <CopyLink
            link={() => props.shareUrl ?? window.location.href}
            privateGrid={props.privateLink}
            onShare={props.onShare}
            label="Copy the link"
          />
        </div>
        {props.rowsOmitted ? (
          <p className="studio-warning">
            The pasted rows are too many for a link, so it holds the columns
            only. Saved grids (with an account) will keep the rows.
          </p>
        ) : null}
      </Section>

      <Section title="Coding agent">
        <p className="studio-muted">
          A prompt for Claude Code, Cursor or Codex: the spec and the generated
          component, with instructions to fit it into your project.
        </p>
        <CopyButton
          text={() => agentPrompt(spec, project)}
          label="Copy the prompt"
        />
      </Section>

      <Section title="GridSpec">
        <p className="studio-muted">
          The configuration as JSON: version it, diff it, or open it again in
          Studio later.
        </p>
        <CopyButton
          text={() => JSON.stringify(specForSharing(spec), null, 2)}
          label="Copy the JSON"
        />
      </Section>
    </div>
  );
}

/** pasted rows can make a data file of megabytes: the view shows its start */
const MAX_SHOWN = 40_000;

function shownCode(code: string) {
  return code.length > MAX_SHOWN
    ? `${code.slice(0, MAX_SHOWN)}\n\n// … ${Math.round(
        code.length / 1024,
      )} KB in all: Copy copies the whole file`
    : code;
}

/**
 * The highlighted HTML of a file. Until it is ready (shiki loads on first
 * use) and while an edit is being highlighted, the last HTML of the same file
 * stays up, so the code doesn't flash between plain and colored text.
 */
function useHighlighted(path: string, code: string, lang: string) {
  const [result, setResult] = React.useState<{
    path: string;
    html: string;
  } | null>(null);
  React.useEffect(() => {
    let cancelled = false;
    const timer = window.setTimeout(() => {
      highlight(code, lang).then(
        (html) => !cancelled && setResult({ path, html }),
        () => !cancelled && setResult(null),
      );
    }, 80);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [path, code, lang]);
  return result?.path === path ? result.html : null;
}

export function CodeView(props: {
  project: GeneratedProject;
  framework: Framework;
}) {
  const { files } = props.project;
  const [active, setActive] = React.useState(0);
  const file = files[Math.min(active, files.length - 1)];
  const code = shownCode(file.code);
  const html = useHighlighted(
    file.path,
    code,
    languageOf(file.path, props.framework),
  );
  return (
    <div className="studio-code">
      <div className="studio-code__tabs" role="tablist">
        {files.map((item, index) => (
          <button
            key={item.path}
            type="button"
            role="tab"
            aria-selected={item === file}
            onClick={() => setActive(index)}
            title={item.path}
          >
            {item.path.split('/').pop()}
          </button>
        ))}
        <span className="studio-grow" />
        <CopyButton text={file.code} />
      </div>
      <div className="studio-code__path">{file.path}</div>
      {/* .dk-demo: docs-kit's code styles (react/styles.css, styles/docs-kit.css) */}
      {html ? (
        <div
          className="dk-demo studio-code__body"
          dangerouslySetInnerHTML={{ __html: html }}
        />
      ) : (
        <div className="dk-demo studio-code__body">
          <pre className="shiki studio-code__plain">
            <code>{code}</code>
          </pre>
        </div>
      )}
    </div>
  );
}

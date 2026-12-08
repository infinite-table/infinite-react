'use client';

/*
 * The Vue and Angular previews: the generated component, running in the
 * framework it was generated for.
 *
 * The site is a React app, so the other frameworks run in a page of their
 * own, in an iframe: a docs demo page (content/studio/<framework>-studio-
 * preview.demo.*), which has the framework, the library and the themes. The
 * generated files are compiled in the browser, by the compiler that rebuilds
 * edited docs demos, and the page runs the result. So the preview is the code
 * in the code panel, not a second implementation of the spec.
 */

import type {
  CompileOptions,
  Compiler,
  CompilerConfig,
} from '@thedatagrid/docs-kit/demos/client';
import * as React from 'react';

import type { GeneratedProject } from './codegen/model';
import type { Framework, ThemeMode } from './spec';

/** What the preview of a framework needs from its demo build (manifest.json). */
export type FrameRuntime = {
  /** the URL of the preview page */
  page: string;
  compiler: CompilerConfig;
  options: CompileOptions;
};

export type FrameRuntimes = Partial<Record<Framework, FrameRuntime>>;

const LABELS: Record<Framework, string> = {
  react: 'React',
  vue: 'Vue',
  angular: 'Angular',
};

/**
 * The exported component has a fixed height, for a page it knows nothing
 * about. In the preview it fills the page instead.
 */
const PAGE_CSS = `
/* the text size of the React preview (.studio in studio.css) */
body {
  font-size: 14px;
  line-height: 1.5;
}
#root > div,
[data-dk-demo-host] > div {
  flex: 1 1 0;
  min-height: 0;
  height: auto !important;
}
`;

const PREVIEW_ENTRY = 'studio-preview-entry.ts';

/** the files to compile, and the one whose default export is the component */
export function compileRequest(project: GeneratedProject) {
  const files: Record<string, string> = {};
  for (const file of project.files) files[file.path] = file.code;
  const { component } = project;
  // a Vue component is its file's default export
  if (component.path.endsWith('.vue')) return { files, entry: component.path };

  const slash = component.path.lastIndexOf('/');
  const dir = component.path.slice(0, slash + 1);
  const module = component.path.slice(slash + 1).replace(/\.tsx?$/, '');
  const entry = `${dir}${PREVIEW_ENTRY}`;
  files[
    entry
  ] = `export { ${component.name} as default } from './${module}';\n`;
  return { files, entry };
}

function compileOptions(runtime: FrameRuntime): CompileOptions {
  return {
    ...runtime.options,
    define: {
      ...runtime.options.define,
      // the generated code reads the licence key from the environment of the
      // user's build; the preview page has the site's key already
      'import.meta.env.VITE_INFINITE_LICENSE_KEY': 'undefined',
    },
  };
}

function errorText(errors: { text: string; file?: string; line?: number }[]) {
  return errors
    .map((error) =>
      error.file
        ? `${error.file}${error.line ? `:${error.line}` : ''}: ${error.text}`
        : error.text,
    )
    .join('\n');
}

type Status = 'starting' | 'running' | 'failed';

export function FramePreview(props: {
  framework: Framework;
  runtime: FrameRuntime;
  project: GeneratedProject;
  mode: ThemeMode;
  /** the grid's root element in the preview page, after each render */
  onGridElement?: (element: HTMLElement | null) => void;
}) {
  const { runtime, project, mode } = props;
  const frameRef = React.useRef<HTMLIFrameElement>(null);
  const compilerRef = React.useRef<Compiler | null>(null);
  const [pageReady, setPageReady] = React.useState(false);
  const [status, setStatus] = React.useState<Status>('starting');
  const [failure, setFailure] = React.useState<string | null>(null);
  // the mode the page opens in; later changes are messages
  const [initialMode] = React.useState(mode);
  const onGridElement = React.useRef(props.onGridElement);
  onGridElement.current = props.onGridElement;

  const post = React.useCallback((message: Record<string, unknown>) => {
    frameRef.current?.contentWindow?.postMessage(
      message,
      window.location.origin,
    );
  }, []);

  React.useEffect(() => {
    const onMessage = (event: MessageEvent) => {
      if (event.source !== frameRef.current?.contentWindow) return;
      if (event.data?.type === 'demo-ready') setPageReady(true);
      // the page shows the error itself, over the grid
      if (event.data?.type === 'demo-error') setStatus('failed');
    };
    window.addEventListener('message', onMessage);
    return () => window.removeEventListener('message', onMessage);
  }, []);

  React.useEffect(
    () => () => {
      compilerRef.current?.dispose?.();
      compilerRef.current = null;
      onGridElement.current?.(null);
    },
    [],
  );

  React.useEffect(() => {
    if (pageReady) post({ type: 'set-theme', theme: mode });
  }, [pageReady, mode, post]);

  React.useEffect(() => {
    if (!pageReady) return;
    let cancelled = false;
    let watching = 0;

    /** the grid of this render: the page replaces the previous one */
    const reportGrid = (previous: Element | null, started: number) => {
      if (cancelled) return;
      const grid =
        frameRef.current?.contentDocument?.querySelector<HTMLElement>(
          '.Infinite',
        ) ?? null;
      if (grid && grid !== previous) {
        setStatus('running');
        onGridElement.current?.(grid);
        return;
      }
      // a component that fails to render never shows a grid
      if (performance.now() - started > 10_000) return;
      watching = requestAnimationFrame(() => reportGrid(previous, started));
    };

    const timer = window.setTimeout(async () => {
      try {
        if (!compilerRef.current) {
          const { createCompiler } = await import(
            '@thedatagrid/docs-kit/demos/client'
          );
          if (cancelled) return;
          compilerRef.current = createCompiler(
            runtime.compiler,
            compileOptions(runtime),
          );
        }
        const result = await compilerRef.current.compile(
          compileRequest(project),
        );
        if (cancelled) return;
        if (!result.ok) {
          // shown by the page, over the grid
          setStatus('failed');
          post({
            type: 'demo-compile-error',
            message: errorText(result.errors),
          });
          return;
        }
        setFailure(null);
        const previous =
          frameRef.current?.contentDocument?.querySelector('.Infinite') ?? null;
        post({
          type: 'demo-update',
          js: result.js,
          css: `${result.css}\n${PAGE_CSS}`,
        });
        reportGrid(previous, performance.now());
      } catch (error) {
        if (cancelled) return;
        setFailure(error instanceof Error ? error.message : String(error));
        setStatus('failed');
      }
    }, 200);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
      cancelAnimationFrame(watching);
    };
  }, [pageReady, project, runtime, post]);

  const label = LABELS[props.framework];
  return (
    <div
      className="studio-preview__grid studio-frame"
      data-status={status}
      data-framework={props.framework}
    >
      <iframe
        ref={frameRef}
        className="studio-frame__page"
        src={`${runtime.page}?theme=${initialMode}`}
        title={`${label} preview of the grid`}
        allow="clipboard-read; clipboard-write"
      />
      {status === 'starting' ? (
        <p className="studio-muted studio-frame__status">
          Starting the {label} preview…
        </p>
      ) : null}
      {/* the compiler itself didn't load: the page has nothing to show */}
      {status === 'failed' && failure ? (
        <pre className="studio-error studio-frame__status">{failure}</pre>
      ) : null}
    </div>
  );
}

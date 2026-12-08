/*
 * "Open in CodeSandbox / StackBlitz": the generated project as a runnable
 * sandbox, through the forms the docs demos fork with (docs-kit). React goes
 * to CodeSandbox, Vue and Angular to StackBlitz, which runs them in the
 * browser with no sign-in.
 *
 * The sandbox gets the files of the code panel as they are, plus one small
 * file that puts the grid on the page.
 */

import { type ForkFile, forkForm } from '@thedatagrid/docs-kit/fork';

import type { GeneratedProject } from './codegen/model';
import type { Framework, GridSpec } from './spec';

export const SANDBOX_NAMES: Record<Framework, string> = {
  react: 'CodeSandbox',
  vue: 'StackBlitz',
  angular: 'StackBlitz',
};

/** The published version of each framework's package, to pin in the sandbox. */
export type SandboxVersions = Partial<Record<Framework, string>>;

type Sandbox = {
  files: ForkFile[];
  /** the file whose default export the sandbox renders */
  entry: string;
  sourceReplacements?: Record<string, string>;
  globalStyles?: string[];
};

const dirOf = (path: string) => path.slice(0, path.lastIndexOf('/') + 1);
const moduleOf = (path: string) =>
  path.slice(path.lastIndexOf('/') + 1).replace(/\.tsx?$/, '');

function reactSandbox(project: GeneratedProject): Sandbox {
  const { component } = project;
  const entry = `${dirOf(component.path)}App.tsx`;
  return {
    files: [
      ...project.files.map((file) => ({ path: file.path, content: file.code })),
      {
        path: entry,
        content: `import { ${component.name} } from './${moduleOf(
          component.path,
        )}';

export default function App() {
  return <${component.name} />;
}
`,
      },
    ],
    entry,
    // the sandbox is a create-react-app project, not a Vite one
    sourceReplacements: {
      'import.meta.env.VITE_INFINITE_LICENSE_KEY as string | undefined':
        'process.env.REACT_APP_INFINITE_LICENSE_KEY',
    },
  };
}

function vueSandbox(project: GeneratedProject): Sandbox {
  return {
    files: project.files.map((file) => ({
      path: file.path,
      content: file.code,
    })),
    // a Vue component is its file's default export
    entry: project.component.path,
  };
}

function angularSandbox(project: GeneratedProject): Sandbox {
  const { component } = project;
  const entry = `${dirOf(component.path)}app.ts`;
  return {
    files: [
      ...project.files
        // the global stylesheet: the sandbox lists the grid's CSS in
        // angular.json instead (globalStyles)
        .filter((file) => file.language !== 'css')
        .map((file) => ({ path: file.path, content: file.code })),
      {
        path: entry,
        content: `import { Component } from '@angular/core';

import { ${component.name} } from './${moduleOf(component.path)}';

@Component({
  selector: 'app-root',
  imports: [${component.name}],
  template: \`<${component.selector} />\`,
})
export default class App {}
`,
      },
    ],
    entry,
    globalStyles: project.css,
  };
}

/** The page around the grid, in the mode of its theme. */
function pageStyles(spec: GridSpec) {
  const dark = spec.theme.mode === 'dark';
  return `body {
  padding: 16px;
  background: ${dark ? '#101114' : '#ffffff'};
  color-scheme: ${dark ? 'dark' : 'light'};
}`;
}

/** The files of the sandbox: the generated ones, and the entry that mounts the grid. */
export function sandboxProject(
  framework: Framework,
  project: GeneratedProject,
): Sandbox {
  return framework === 'vue'
    ? vueSandbox(project)
    : framework === 'angular'
    ? angularSandbox(project)
    : reactSandbox(project);
}

/** The form that opens the project as a sandbox: its `action` and hidden fields. */
export function sandboxForm(
  spec: GridSpec,
  project: GeneratedProject,
  versions: SandboxVersions = {},
) {
  const sandbox = sandboxProject(spec.framework, project);
  const version = versions[spec.framework];
  const form = forkForm(sandbox.files, {
    framework: spec.framework,
    title: `${spec.title} (Infinite Table Studio)`,
    entry: sandbox.entry,
    dependencies: version ? { [project.packageName]: version } : undefined,
    globalStyles: sandbox.globalStyles,
    sourceReplacements: sandbox.sourceReplacements,
    styles: pageStyles(spec),
  });
  return showingComponent(form, project);
}

/**
 * The sandbox opens with the grid component in its editor, not the entry
 * that only mounts it. The files share a folder, which the sandbox calls
 * `src`.
 */
function showingComponent(
  form: ReturnType<typeof forkForm>,
  project: GeneratedProject,
) {
  const { path } = project.component;
  const file = `src/${path.slice(path.lastIndexOf('/') + 1)}`;
  if ('query' in form.fields) {
    // CodeSandbox
    return { ...form, fields: { ...form.fields, query: `file=/${file}` } };
  }
  // StackBlitz
  const action = new URL(form.action);
  action.searchParams.set('file', file);
  return { ...form, action: action.toString() };
}

/** Posts the project to its sandbox, in a new tab. Call it from a click. */
export function openSandbox(
  spec: GridSpec,
  project: GeneratedProject,
  versions?: SandboxVersions,
) {
  const form = sandboxForm(spec, project, versions);
  const element = document.createElement('form');
  element.action = form.action;
  element.method = 'POST';
  element.target = '_blank';
  element.style.display = 'none';
  for (const [name, value] of Object.entries(form.fields)) {
    const input = document.createElement('input');
    input.type = 'hidden';
    input.name = name;
    input.value = value;
    element.appendChild(input);
  }
  document.body.appendChild(element);
  element.submit();
  element.remove();
}

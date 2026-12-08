#!/usr/bin/env node
// Type-checks the code Studio exports (src/components/studio/codegen), and
// what Studio adds to it for a sandbox and for the Vue / Angular previews.
//
// Generates every spec of src/components/studio/fixtures.ts in React, Vue and
// Angular into www/.studio-check/: the files of the project as a sandbox
// (sandbox.ts: the exported files plus the entry that mounts the grid). It
// also builds the sandbox form and the preview's compile request of each, so
// a path that clashes with the sandbox template fails here. Then it checks
// each framework's files with the same compilers and settings as the docs
// demos:
//   - React: tsc, against the library source (like tsconfig.json);
//   - Vue: vue-tsc (like tsconfig.vue.json);
//   - Angular: ngc with strict templates (like tsconfig.angular.json).
//
//   node scripts/check-studio.mjs [--keep]    (--keep leaves .studio-check/ in place)

import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const WWW = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const OUT = path.join(WWW, '.studio-check');
const keep = process.argv.includes('--keep');

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT, { recursive: true });

// bundle the generators (TypeScript, extensionless imports) into one module
const bundle = path.join(OUT, 'codegen.mjs');
const esbuild = await import(
  path.join(WWW, 'node_modules/esbuild/lib/main.js')
);
await esbuild.build({
  stdin: {
    contents: `export { FIXTURES } from './fixtures';
export { generateReact, generateVue, generateAngular } from './codegen/frameworks';
export { sandboxForm, sandboxProject } from './sandbox';
export { compileRequest } from './FramePreview';`,
    resolveDir: path.join(WWW, 'src/components/studio'),
    loader: 'ts',
  },
  // FramePreview.tsx is a component: only its compileRequest runs here
  external: ['react'],
  jsx: 'automatic',
  bundle: true,
  format: 'esm',
  platform: 'node',
  outfile: bundle,
  logLevel: 'error',
});
const {
  FIXTURES,
  generateReact,
  generateVue,
  generateAngular,
  sandboxForm,
  sandboxProject,
  compileRequest,
} = await import(pathToFileURL(bundle).href);

const GENERATORS = {
  react: generateReact,
  vue: generateVue,
  angular: generateAngular,
};
let fileCount = 0;
for (const [framework, generate] of Object.entries(GENERATORS)) {
  for (const [name, spec] of Object.entries(FIXTURES)) {
    const project = generate({ ...spec, framework });
    for (const file of sandboxProject(framework, project).files) {
      if (file.path.endsWith('.css')) continue;
      const target = path.join(OUT, framework, name, file.path);
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, file.content);
      fileCount++;
    }
    // both throw when a file is missing or clashes with the sandbox template
    const form = sandboxForm({ ...spec, framework }, project, {
      [framework]: '0.0.0',
    });
    if (!/^https:\/\/(codesandbox\.io|stackblitz\.com)\//.test(form.action)) {
      throw new Error(
        `${framework}/${name}: unexpected sandbox ${form.action}`,
      );
    }
    if (framework !== 'react') {
      const request = compileRequest(project);
      if (!(request.entry in request.files)) {
        throw new Error(`${framework}/${name}: the preview entry is missing`);
      }
    }
  }
}

const env = `// what the generated code expects from its project
interface ImportMeta {
  readonly env: Record<string, string | undefined>;
}
declare module '*.css';
`;
fs.writeFileSync(path.join(OUT, 'env.d.ts'), env);

const write = (name, config) =>
  fs.writeFileSync(path.join(OUT, name), JSON.stringify(config, null, 2));

// React: against the published type declarations (source/dist), as a user's project would
write('tsconfig.react.json', {
  compilerOptions: {
    target: 'ES2020',
    module: 'ESNext',
    moduleResolution: 'bundler',
    lib: ['ES2020', 'DOM', 'DOM.Iterable'],
    jsx: 'react-jsx',
    strict: true,
    noUnusedLocals: true,
    noEmit: true,
    skipLibCheck: true,
    types: [],
    paths: {
      react: ['../node_modules/@types/react'],
      'react/jsx-runtime': ['../node_modules/@types/react/jsx-runtime'],
      '@infinite-table/infinite-react': ['../../source/dist/index.d.ts'],
    },
  },
  include: ['react/**/*.ts', 'react/**/*.tsx', 'env.d.ts'],
});
write('tsconfig.vue.json', {
  extends: '../tsconfig.vue.json',
  compilerOptions: { noUnusedLocals: true },
  include: [
    'vue/**/*.vue',
    'vue/**/*.ts',
    'env.d.ts',
    '../../source/globals.d.ts',
  ],
});
write('tsconfig.angular.json', {
  extends: '../tsconfig.angular.json',
  compilerOptions: { noUnusedLocals: true },
  include: ['angular/**/*.ts', 'env.d.ts', '../../source/globals.d.ts'],
});

const checks = [
  ['React', path.join(WWW, 'node_modules/.bin/tsc'), 'tsconfig.react.json'],
  ['Vue', path.join(WWW, 'node_modules/.bin/vue-tsc'), 'tsconfig.vue.json'],
  [
    'Angular',
    path.join(WWW, '../source/node_modules/.bin/ngc'),
    'tsconfig.angular.json',
  ],
];

let failed = false;
for (const [label, bin, config] of checks) {
  const started = Date.now();
  const result = spawnSync(bin, ['--noEmit', '-p', path.join(OUT, config)], {
    cwd: WWW,
    encoding: 'utf8',
  });
  const output = `${result.stdout ?? ''}${result.stderr ?? ''}`.trim();
  const ok = result.status === 0;
  failed ||= !ok;
  console.log(
    `${ok ? 'ok  ' : 'FAIL'} ${label} (${(
      (Date.now() - started) /
      1000
    ).toFixed(1)}s)`,
  );
  if (!ok) console.log(output);
}

console.log(
  `${fileCount} generated files, ${
    Object.keys(FIXTURES).length
  } specs × 3 frameworks`,
);
if (!keep && !failed) {
  fs.rmSync(OUT, { recursive: true, force: true });
} else {
  console.log(`generated files kept in ${path.relative(process.cwd(), OUT)}/`);
}
process.exit(failed ? 1 : 0);

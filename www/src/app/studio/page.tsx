import fs from 'node:fs';

import type { DemoManifest } from '@thedatagrid/docs-kit/demos';

import type {
  FrameRuntime,
  FrameRuntimes,
} from '@www/components/studio/FramePreview';
import type { SandboxVersions } from '@www/components/studio/sandbox';
import { FRAMEWORK_PACKAGES } from '@www/components/studio/spec';
import { Studio } from '@www/components/studio/Studio';
import { asMeta } from '@www/utils/asMeta';
import { DOCS_DEMO_MANIFESTS } from '@www/utils/docsKit';

export const metadata = asMeta(
  {
    title: 'Studio | Infinite Table DataGrid for React, Vue and Angular',
    description:
      'Design a data grid in the browser: pick a framework and some data, set up columns, sorting, grouping, selection and a theme on a live grid, then export the code for React, Vue or Angular.',
  },
  'studio',
);

/**
 * The page the preview of a framework runs in, and the compiler for the code
 * Studio sends it: both from the docs-kit demo build of that framework
 * (content/studio/<framework>-studio-preview.demo.*).
 */
function readManifest(framework: keyof typeof DOCS_DEMO_MANIFESTS) {
  const file = DOCS_DEMO_MANIFESTS[framework];
  return {
    file,
    manifest: JSON.parse(fs.readFileSync(file, 'utf8')) as DemoManifest,
  };
}

function frameRuntime(framework: 'vue' | 'angular'): FrameRuntime {
  const { file, manifest } = readManifest(framework);
  const page = manifest.demos[`studio/${framework}-studio-preview`]?.html;
  if (!page) {
    throw new Error(
      `The ${framework} demo "studio/${framework}-studio-preview" is not in ${file}: run \`npm run build-demos\`.`,
    );
  }
  return {
    page,
    compiler: manifest.editor.compiler,
    options: manifest.editor.options,
  };
}

/** The version the docs demos pin when they fork: the published one. */
function sandboxVersions(): SandboxVersions {
  const versions: SandboxVersions = {};
  for (const framework of ['react', 'vue', 'angular'] as const) {
    const { manifest } = readManifest(framework);
    versions[framework] =
      manifest.fork.dependencies?.[FRAMEWORK_PACKAGES[framework]];
  }
  return versions;
}

export default function StudioPage() {
  const frames: FrameRuntimes = {
    vue: frameRuntime('vue'),
    angular: frameRuntime('angular'),
  };
  return <Studio frames={frames} sandboxVersions={sandboxVersions()} />;
}

/*
 * The React, Vue and Angular renderings of a GridModel (model.ts).
 */

import type { GridSpec } from '../spec';
import {
  type GeneratedFile,
  type GeneratedProject,
  type GridModel,
  type Prop,
  buildModel,
  declCode,
  quote,
} from './model';

const INDENT = '  ';

function indent(text: string, depth: number) {
  const pad = INDENT.repeat(depth);
  return text
    .split('\n')
    .map((line) => (line ? pad + line : line))
    .join('\n');
}

function importLines(model: GridModel, typesFromLocalFile: boolean) {
  const lines = [
    `import { ${model.valueImports.join(', ')} } from '${model.packageName}';`,
  ];
  lines.push(
    `import type {\n${model.typeImports
      .map((name) => `  ${name},`)
      .join('\n')}\n} from '${model.packageName}';`,
  );
  if (typesFromLocalFile) {
    lines.push(`import type { ${model.rowTypeName} } from './types';`);
  }
  if (model.dataFile) {
    lines.push(`import { rows } from './${model.dataFile.module}';`);
  }
  return lines.join('\n');
}

/** the row type, helpers and declarations shared by every framework's script */
function scriptBody(model: GridModel, licenseKeyDecl: string) {
  const parts: string[] = [];
  if (!model.dataFile) parts.push(model.rowType);
  parts.push(licenseKeyDecl);
  parts.push(...model.helpers);
  parts.push(...model.decls.map(declCode));
  return parts.join('\n\n');
}

function typesFile(model: GridModel, srcDir: string): GeneratedFile[] {
  if (!model.dataFile) return [];
  return [
    { path: `${srcDir}/types.ts`, language: 'ts', code: `${model.rowType}\n` },
    {
      path: `${srcDir}/${model.dataFile.module}.ts`,
      language: 'ts',
      code: model.dataFile.code,
    },
  ];
}

const LICENSE_COMMENT = `// Without a licence key the grid shows a "Powered by Infinite Table" footer.
// See https://infinite-table.com/docs/learn/getting-started/licensing`;

const VITE_LICENSE_KEY = `${LICENSE_COMMENT}
const licenseKey = import.meta.env.VITE_INFINITE_LICENSE_KEY as string | undefined;`;

/** what the preview and the sandbox forks need to know about a project */
function projectInfo(
  model: GridModel,
  component: GeneratedProject['component'],
): Pick<GeneratedProject, 'component' | 'packageName' | 'css'> {
  return {
    component,
    packageName: model.packageName,
    css: model.cssFiles.map((file) => `${model.packageName}/${file}`),
  };
}

function installCommand(model: GridModel) {
  return `npm install ${model.packageName}`;
}

function commonNotes(spec: GridSpec): string[] {
  const notes: string[] = [];
  if (spec.data.kind === 'inline' && spec.data.omitted) {
    notes.push(
      'The share link left the pasted rows out: paste them again to export them.',
    );
  }
  if (spec.data.kind === 'tdgp') {
    notes.push(
      `The data loads from ${spec.data.url}, a TDGP server. Point the URL at your own server, or replace the data function.`,
    );
  }
  return notes;
}

/* ---- React ---------------------------------------------------------------- */

function reactProp(prop: Prop) {
  if ('text' in prop) return `${prop.name}=${JSON.stringify(prop.text)}`;
  if ('ref' in prop) return `${prop.name}={${prop.ref}}`;
  return `${prop.name}={${prop.expr}}`;
}

function reactProps(props: Prop[], depth: number) {
  return props
    .map((prop) => `${INDENT.repeat(depth)}${reactProp(prop)}`)
    .join('\n');
}

export function generateReact(spec: GridSpec): GeneratedProject {
  const model = buildModel(spec);
  const name = model.componentName;
  const css = model.cssFiles.map(
    (file) => `import '${model.packageName}/${file}';`,
  );
  if (model.varsCss) css.push(`import './${name}.css';`);

  const code = `${importLines(model, !!model.dataFile)}
${css.join('\n')}

${scriptBody(model, VITE_LICENSE_KEY)}

export function ${name}() {
  return (
    <div className=${JSON.stringify(model.wrapperClassName)} style={{ height: ${
    model.height
  } }}>
      <DataSource<${model.rowTypeName}>
${reactProps(model.dataSourceProps, 4)}
      >
        <InfiniteTable<${model.rowTypeName}>
${reactProps(model.tableProps, 5)}
        />
      </DataSource>
    </div>
  );
}
`;
  const files: GeneratedFile[] = [
    { path: `src/${name}.tsx`, language: 'tsx', code },
  ];
  if (model.varsCss) {
    files.push({
      path: `src/${name}.css`,
      language: 'css',
      code: model.varsCss,
    });
  }
  files.push(...typesFile(model, 'src'));
  return {
    files,
    ...projectInfo(model, { path: `src/${name}.tsx`, name }),
    install: installCommand(model),
    notes: [
      `Render <${name} /> anywhere in your app. The licence key is read from VITE_INFINITE_LICENSE_KEY (a Vite project); use your build tool's way of reading environment variables otherwise.`,
      ...commonNotes(spec),
    ],
  };
}

/* ---- Vue ------------------------------------------------------------------ */

function vueProp(prop: Prop) {
  if ('text' in prop) return `${prop.name}=${JSON.stringify(prop.text)}`;
  if ('ref' in prop) return `:${prop.name}="${prop.ref}"`;
  return `:${prop.name}="${prop.expr}"`;
}

export function generateVue(spec: GridSpec): GeneratedProject {
  const model = buildModel(spec);
  const name = model.componentName;
  const css = model.cssFiles.map(
    (file) => `import '${model.packageName}/${file}';`,
  );
  const props = (list: Prop[], depth: number) =>
    list.map((prop) => `${INDENT.repeat(depth)}${vueProp(prop)}`).join('\n');

  const code = `<script setup lang="ts">
${importLines(model, !!model.dataFile)}
${css.join('\n')}

${scriptBody(model, VITE_LICENSE_KEY)}
</script>

<template>
  <div class=${JSON.stringify(model.wrapperClassName)} style="height: ${
    model.height
  }px">
    <DataSource
${props(model.dataSourceProps, 3)}
    >
      <InfiniteTable
${props(model.tableProps, 4)}
      />
    </DataSource>
  </div>
</template>
${model.varsCss ? `\n<style>\n${model.varsCss}</style>\n` : ''}`;
  return {
    files: [
      { path: `src/${name}.vue`, language: 'vue', code },
      ...typesFile(model, 'src'),
    ],
    ...projectInfo(model, { path: `src/${name}.vue`, name }),
    install: installCommand(model),
    notes: [
      `Use <${name} /> in any component. The licence key is read from VITE_INFINITE_LICENSE_KEY.`,
      ...commonNotes(spec),
    ],
  };
}

/* ---- Angular -------------------------------------------------------------- */

function angularProp(prop: Prop) {
  if ('text' in prop) return `${prop.name}=${JSON.stringify(prop.text)}`;
  if ('ref' in prop) return `[${prop.name}]="${prop.ref}"`;
  return `[${prop.name}]="${prop.expr}"`;
}

function kebab(name: string) {
  return name.replace(/([a-z0-9])([A-Z])/g, '$1-$2').toLowerCase();
}

const ANGULAR_LICENSE_KEY = `${LICENSE_COMMENT}
// Read it from your environment configuration, e.g. environment.infiniteLicenseKey.
const licenseKey: string | undefined = undefined;`;

export function generateAngular(spec: GridSpec): GeneratedProject {
  const model = buildModel(spec);
  const name = model.componentName;
  const fileName = kebab(name).replace(/-grid$/, '') + '-grid';
  const props = (list: Prop[], depth: number) =>
    list
      .map((prop) => `${INDENT.repeat(depth)}${angularProp(prop)}`)
      .join('\n');
  const fields = [
    ...new Set(
      [...model.dataSourceProps, ...model.tableProps]
        .filter((prop): prop is { name: string; ref: string } => 'ref' in prop)
        .map((prop) => prop.ref),
    ),
  ];

  const template = `<div class=${JSON.stringify(
    model.wrapperClassName,
  )} style="height: ${model.height}px">
  <infinite-data-source
${props(model.dataSourceProps, 2)}
  >
    <infinite-table
${props(model.tableProps, 3)}
    />
  </infinite-data-source>
</div>`;

  const code = `import { Component } from '@angular/core';
${importLines(model, !!model.dataFile)}

${scriptBody(model, ANGULAR_LICENSE_KEY)}

@Component({
  selector: ${quote(`app-${fileName}`)},
  imports: [DataSource, InfiniteTable],
  template: \`
${indent(template, 2)}
  \`,${
    model.varsCss
      ? `\n  styles: \`\n${indent(model.varsCss.trimEnd(), 2)}\n  \`,`
      : ''
  }
})
export class ${name} {
${fields.map((field) => `  protected readonly ${field} = ${field};`).join('\n')}
}
`;
  const styles = model.cssFiles
    .map((file) => `@import '${model.packageName}/${file}';`)
    .join('\n');
  return {
    files: [
      { path: `src/app/${fileName}.ts`, language: 'ts', code },
      ...typesFile(model, 'src/app'),
      {
        path: 'src/styles.css',
        language: 'css',
        code: `/* the grid's CSS, in your global stylesheet */\n${styles}\n`,
      },
    ],
    ...projectInfo(model, {
      path: `src/app/${fileName}.ts`,
      name,
      selector: `app-${fileName}`,
    }),
    install: installCommand(model),
    notes: [
      `Add ${name} to the imports of the component that shows it, and the CSS to your global styles (src/styles.css, or the styles of angular.json).`,
      ...commonNotes(spec),
    ],
  };
}

export function generateProject(spec: GridSpec): GeneratedProject {
  switch (spec.framework) {
    case 'vue':
      return generateVue(spec);
    case 'angular':
      return generateAngular(spec);
    default:
      return generateReact(spec);
  }
}

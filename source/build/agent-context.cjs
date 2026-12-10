/**
 * What a coding agent reads first in a package, before any docs: the README
 * and the type declarations. Both have the facts that make a first grid work,
 * for the framework of the package:
 *
 * - the "read this first" block of the README, at the end of its
 *   "🤖 Coding agents" section (the top of the README is for people), which
 *   copyReadme.js puts in each package. The root README.md has the React
 *   one, between the `readme:read-this-first` markers: every build fails when
 *   it is out of date, and `node build/copyReadme.js --update-root` rewrites
 *   it;
 * - a header of comments on index.d.ts and index.d.mts, which
 *   `node build/agent-context.cjs <out folder>` writes (`write-dts-header`,
 *   a step of the three builds).
 *
 * The minimal grid of each README is the one of the agent skill, between the
 * `readme:minimal-grid` markers of skills/infinite-dev/references/<framework>.md,
 * so the two can't drift apart.
 *
 * check-package.mjs (React, Vue) and check-angular-package.cjs check both.
 */
const fs = require('fs');
const path = require('path');

const SOURCE = path.resolve(__dirname, '..');
const SITE = 'https://infinite-table.com';
const SKILL_COMMAND = 'npx skills add https://infinite-table.com';

const BLOCK_START = '<!-- readme:read-this-first:start -->';
const BLOCK_END = '<!-- readme:read-this-first:end -->';
/** The heading of the README section that the block ends. */
const AGENTS_SECTION = '🤖 Coding agents';

const GRID_START = '<!-- readme:minimal-grid:start -->';
const GRID_END = '<!-- readme:minimal-grid:end -->';

/** What differs per framework. The rest of the text is the same. */
const FRAMEWORKS = {
  react: {
    label: 'React',
    package: '@infinite-table/infinite-react',
    docs: `${SITE}/docs`,
    llms: `${SITE}/react/llms.md`,
    readme: {
      components:
        '`DataSource` holds the data and what is done with it: `data`, `primaryKey`, `sortInfo`, `filterValue`, `groupBy`, `lazyLoad`. `InfiniteTable` goes inside it and shows the rows: `columns`, `rowHeight`, `licenseKey`.',
      height:
        "The grid has no height of its own: without one it is 100px high. Give it one with `domProps={{ style: { height: 500 } }}`, or `height: '100%'` in an element that has a height. `InfiniteTable` has no `style` or `className` prop: they go in `domProps`.",
      css: "Import the CSS once: `import '@infinite-table/infinite-react/index.css'`.",
      controlled:
        '`defaultSortInfo` sets where the sort starts, and the grid does the rest. `sortInfo` is controlled: it changes only when you update it in `onSortInfoChange`. The same goes for `filterValue`, `groupBy`, `rowSelection` and the other state.',
      licenseKey:
        'goes in the `licenseKey` prop (or in `InfiniteTable.licenseKey`, for every grid), read from an environment variable',
      warnings:
        'They come from the development build, which Vite, webpack, Next.js and the other bundlers load while you develop.',
    },
    dts: {
      components: [
        'DataSource holds the data: data, primaryKey (unique in every row),',
        'sortInfo, filterValue, groupBy, lazyLoad. InfiniteTable goes inside it:',
        'columns, rowHeight, licenseKey.',
      ],
      height:
        'The grid has no height of its own: domProps={{ style: { height: 500 } }}.',
      css: "Import '@infinite-table/infinite-react/index.css' once.",
      controlled: [
        'defaultSortInfo sets where the sort starts; sortInfo is controlled',
        '(update it in onSortInfoChange). The same for the other state.',
      ],
      licenseKey: [
        'licenseKey (or InfiniteTable.licenseKey) comes from an environment',
        'variable, never from the code. Without a key, the "Powered by Infinite',
        'Table" footer shows: it has to stay visible and unaltered.',
      ],
    },
  },
  vue: {
    label: 'Vue',
    package: '@infinite-table/infinite-vue',
    docs: `${SITE}/vue/docs`,
    llms: `${SITE}/vue/llms.md`,
    readme: {
      components:
        '`DataSource` holds the data and what is done with it: `data`, `primaryKey`, `sortInfo`, `filterValue`, `groupBy`, `lazyLoad`. `InfiniteTable` goes inside it and shows the rows: `columns`, `rowHeight`, `licenseKey`.',
      height:
        'The grid has no height of its own: without one it is 100px high. Give it one with `style="height: 500px"` or a `class` on `<InfiniteTable>`, or `height: 100%` in an element that has a height.',
      css: "Import the CSS once: `import '@infinite-table/infinite-vue/index.css'`.",
      controlled:
        '`defaultSortInfo` sets where the sort starts, and the grid does the rest. `v-model:sortInfo` keeps it in a ref of yours (or `:sortInfo` with `:onSortInfoChange`): with a one-way `:sortInfo` alone, sorting does nothing. The same goes for `filterValue`, `groupBy`, `rowSelection` and the other state.',
      licenseKey:
        'goes in the `licenseKey` prop (or in `InfiniteTable.licenseKey`, for every grid), read from an environment variable',
      warnings:
        'They come from the development build, which Vite, webpack, Nuxt and the other bundlers load while you develop.',
    },
    dts: {
      components: [
        '<DataSource> holds the data: data, primaryKey (unique in every row),',
        'sortInfo, filterValue, groupBy, lazyLoad. <InfiniteTable> goes inside it:',
        'columns, rowHeight, licenseKey.',
      ],
      height:
        'The grid has no height of its own: <InfiniteTable style="height: 500px" />.',
      css: "Import '@infinite-table/infinite-vue/index.css' once.",
      controlled: [
        'defaultSortInfo sets where the sort starts; v-model:sortInfo keeps it',
        'in your state. The same for the other state.',
      ],
      licenseKey: [
        'licenseKey (or InfiniteTable.licenseKey) comes from an environment',
        'variable, never from the code. Without a key, the "Powered by Infinite',
        'Table" footer shows: it has to stay visible and unaltered.',
      ],
    },
  },
  angular: {
    label: 'Angular',
    package: '@infinite-table/infinite-angular',
    docs: `${SITE}/angular/docs`,
    llms: `${SITE}/angular/llms.md`,
    readme: {
      components:
        '`<infinite-data-source>` holds the data and what is done with it: `data`, `primaryKey`, `sortInfo`, `filterValue`, `groupBy`, `lazyLoad`. `<infinite-table>` goes inside it and shows the rows: `columns`, `rowHeight`. Add `DataSource` and `InfiniteTable` to the `imports` of your component.',
      height:
        'The grid has no height of its own: without one it is 100px high. Give it one with `style="height: 500px"` or a class on `<infinite-table>`, or `height: 100%` in an element that has a height. Leave its `display` as it is.',
      css: "Load the CSS once, as a global style: `@import '@infinite-table/infinite-angular/index.css';` at the top of `src/styles.css`.",
      controlled:
        '`[defaultSortInfo]` sets where the sort starts, and the grid does the rest. `[(sortInfo)]` binds it to a signal of yours. The same goes for `filterValue`, `groupBy`, `rowSelection` and the other state.',
      licenseKey:
        'goes in `provideInfiniteTable({ licenseKey })` in `app.config.ts`, read from an environment variable when you build (`ng build --define`)',
      warnings:
        "Like Angular's own checks, they are removed from an optimized build.",
    },
    dts: {
      components: [
        '<infinite-data-source> (DataSource) holds the data: data, primaryKey',
        '(unique in every row), sortInfo, filterValue, groupBy, lazyLoad.',
        '<infinite-table> (InfiniteTable) goes inside it: columns, rowHeight.',
      ],
      height:
        'The grid has no height of its own: <infinite-table style="height: 500px" />.',
      css: "@import '@infinite-table/infinite-angular/index.css' in src/styles.css.",
      controlled: [
        '[defaultSortInfo] sets where the sort starts; [(sortInfo)] binds it to',
        'a signal. The same for the other state.',
      ],
      licenseKey: [
        'provideInfiniteTable({ licenseKey }) in app.config.ts, from an environment',
        'variable (ng build --define), never from the code. Without a key, the',
        '"Powered by Infinite Table" footer shows: it has to stay visible and unaltered.',
      ],
    },
  },
};

/** 'dist-vue' -> 'vue', 'dist-angular' -> 'angular', anything else: 'react' */
function frameworkOfFolder(outFolder) {
  const name = path.basename(outFolder);
  return name === 'dist-vue'
    ? 'vue'
    : name === 'dist-angular'
    ? 'angular'
    : 'react';
}

function between(text, start, end, where) {
  const from = text.indexOf(start);
  const to = text.indexOf(end);
  if (
    from === -1 ||
    to === -1 ||
    to < from ||
    text.indexOf(start, from + 1) !== -1 ||
    text.indexOf(end, to + 1) !== -1
  ) {
    throw new Error(
      `${where} needs one "${start}" and one "${end}", in this order`,
    );
  }
  return {
    from,
    to: to + end.length,
    inner: text.slice(from + start.length, to),
  };
}

/** The minimal grid of the skill, as a code fence. */
function minimalGrid(framework) {
  const file = path.resolve(
    SOURCE,
    '../skills/infinite-dev/references',
    `${framework}.md`,
  );
  const markdown = fs.readFileSync(file, 'utf8');
  const fence = between(
    markdown,
    GRID_START,
    GRID_END,
    path.relative(path.resolve(SOURCE, '..'), file),
  ).inner.trim();
  if (!/^```\w+\n[^]*\n```$/.test(fence)) {
    throw new Error(
      `the minimal grid of ${framework}.md is not one code fence: ${fence.slice(
        0,
        60,
      )}...`,
    );
  }
  return fence;
}

/** The "read this first" block of the README, markers included. */
function readmeBlock(framework) {
  const fw = FRAMEWORKS[framework];
  const r = fw.readme;
  return [
    BLOCK_START,
    'Before you write the first grid, the facts that make it work, for coding agents and for people:',
    '',
    `- ${r.components}`,
    "- `columns` is an object keyed by column id, not an array: `{ price: { field: 'price', type: 'number' } }`. Type it as `InfiniteTablePropColumns<Row>`.",
    "- `primaryKey` names a field that is unique in every row, or is a function that returns a unique key. The grid can't tell apart rows that share a key.",
    `- ${r.height}`,
    `- ${r.css} Dark mode follows the operating system. To follow the app's own switch, put the class \`infinite-theme-mode--dark\` or \`infinite-theme-mode--light\` on an element around the grid.`,
    "- Give number columns `type: 'number'`: without it they sort as text, and 10 comes before 9. Date strings such as `'2026-03-04'` sort with `dataType: 'date', sortType: 'string'`.",
    '- A `data` function returns the rows, or a promise of them. With `lazyLoad` it returns `{ data, totalCount }`. For the server to sort and filter, set `shouldReloadData` to `{ sortInfo: true, filterValue: true }` (the default with `lazyLoad`): otherwise the grid sorts and filters the rows it has, in the browser.',
    `- ${r.controlled}`,
    `- Every feature is free to use. Without a license key, the grid shows a "Powered by Infinite Table" footer, which has to stay visible and unaltered. A key ${r.licenseKey}: never write it in the code.`,
    '',
    'A minimal grid:',
    '',
    minimalGrid(framework),
    '',
    `While you develop, the grid writes warnings to the console that start with \`[Infinite Table]\` and a code, such as \`LAYOUT001\` (the grid has no height) or \`DS002\` (two rows with the same primary key). ${r.warnings} Fix every one: ${fw.docs}/reference/error-codes explains each code.`,
    '',
    `The types of the installed version are in \`node_modules/${fw.package}/index.d.ts\`.`,
    BLOCK_END,
  ].join('\n');
}

/** Puts `block` in place of the one between the markers of `readme`. */
function replaceReadmeBlock(readme, block, where = 'README.md') {
  const { from, to } = between(readme, BLOCK_START, BLOCK_END, where);
  return readme.slice(0, from) + block + readme.slice(to);
}

function currentReadmeBlock(readme, where = 'README.md') {
  const { from, to } = between(readme, BLOCK_START, BLOCK_END, where);
  return readme.slice(from, to);
}

/** The comments at the top of index.d.ts and index.d.mts. */
function dtsHeader(framework, version) {
  const fw = FRAMEWORKS[framework];
  const d = fw.dts;
  const bullet = (lines) =>
    (Array.isArray(lines) ? lines : [lines]).map(
      (line, index) => `${index ? '  ' : '- '}${line}`,
    );
  return [
    `${fw.package} ${version}: Infinite Table for ${fw.label}. Read this first;`,
    'the type declarations follow.',
    '',
    ...bullet(d.components),
    ...bullet(
      'columns is an object keyed by column id: InfiniteTablePropColumns<Row>.',
    ),
    ...bullet(d.height),
    ...bullet(d.css),
    ...bullet([
      "Number columns need type: 'number'. With lazyLoad, the data function",
      'returns { data, totalCount }. Server-side sort and filter: shouldReloadData.',
    ]),
    ...bullet(d.controlled),
    ...bullet(d.licenseKey),
    '',
    'The main types: DataSourceProps, InfiniteTableProps, InfiniteTableColumn,',
    'DataSourceApi, InfiniteTableApi. To find one in index.d.ts:',
    '  grep -nE "^(type|interface) (DataSourceProps|InfiniteTableProps|InfiniteTableColumn)<" index.d.ts',
    '',
    `Docs: ${fw.docs} (add .md to the address of a page)`,
    `The index of the docs, for agents: ${fw.llms}`,
    `Agent skill: ${SKILL_COMMAND}`,
    `Warning and error codes: ${fw.docs}/reference/error-codes`,
  ]
    .map((line) => (line ? `// ${line}` : '//'))
    .join('\n')
    .concat('\n\n');
}

/** The type files of a package that get the header. */
function dtsFiles(packageDir) {
  return ['index.d.ts', 'index.d.mts']
    .map((file) => path.join(packageDir, file))
    .filter((file) => fs.existsSync(file));
}

const HEADER = /^\/\/ @infinite-table\/[^\n]*\n(\/\/[^\n]*\n)*\n/;

/** Writes the header on the type files of `packageDir`, again if it's there. */
function writeDtsHeaders(packageDir) {
  const framework = frameworkOfFolder(packageDir);
  const pkgFile = path.join(packageDir, 'package.json');
  const { version } = JSON.parse(
    fs.readFileSync(
      fs.existsSync(pkgFile) ? pkgFile : path.join(SOURCE, 'package.json'),
      'utf8',
    ),
  );
  const header = dtsHeader(framework, version);
  const files = dtsFiles(packageDir);
  if (!files.length) {
    throw new Error(`${packageDir} has no index.d.ts: build the types first`);
  }
  for (const file of files) {
    const types = fs.readFileSync(file, 'utf8').replace(HEADER, '');
    fs.writeFileSync(file, header + types);
  }
  return files;
}

/**
 * What the package checks report about the README and the type files of a
 * built package: a list of problems, empty when all is well.
 */
function checkAgentContext(packageDir) {
  const framework = frameworkOfFolder(packageDir);
  const problems = [];
  const pkg = JSON.parse(
    fs.readFileSync(path.join(packageDir, 'package.json'), 'utf8'),
  );

  const readme = fs.readFileSync(path.join(packageDir, 'README.md'), 'utf8');
  const block = readmeBlock(framework);
  const at = readme.indexOf(block);
  if (at === -1) {
    problems.push(
      `README.md doesn't have the ${FRAMEWORKS[framework].label} "read this first" block (build/agent-context.cjs)`,
    );
  } else {
    // the top is for people: the block ends the "Coding agents" section,
    // after its paragraphs on llms.md and the skill
    const section = readme.indexOf(`\n## ${AGENTS_SECTION}\n`);
    const before = section === -1 ? '' : readme.slice(section + 1, at);
    const after = readme.slice(at + block.length);
    if (
      section === -1 ||
      section > at ||
      before.includes('\n## ') ||
      !before.includes('/llms.md') ||
      !before.includes(SKILL_COMMAND) ||
      !/^\s*(\n## |$)/.test(after)
    ) {
      problems.push(
        `README.md doesn't have the "read this first" block at the end of its "${AGENTS_SECTION}" section, after the llms.md and skill paragraphs`,
      );
    }
  }
  for (const other of Object.keys(FRAMEWORKS).filter((f) => f !== framework)) {
    if (readme.includes(`${FRAMEWORKS[other].package}/index.css`)) {
      problems.push(
        `README.md imports the CSS of ${FRAMEWORKS[other].package}`,
      );
    }
  }

  const header = dtsHeader(framework, pkg.version);
  const files = dtsFiles(packageDir);
  if (!files.length) {
    problems.push('the package has no index.d.ts');
  }
  for (const file of files) {
    if (!fs.readFileSync(file, 'utf8').startsWith(header)) {
      problems.push(
        `${path.basename(
          file,
        )} doesn't start with the notes for agents of version ${
          pkg.version
        } (npm run write-dts-header)`,
      );
    }
  }
  return problems;
}

module.exports = {
  FRAMEWORKS,
  frameworkOfFolder,
  readmeBlock,
  replaceReadmeBlock,
  currentReadmeBlock,
  dtsHeader,
  writeDtsHeaders,
  checkAgentContext,
};

// node build/agent-context.cjs <out folder>: writes the type file headers
if (require.main === module) {
  const outFolder = process.argv[2] || process.env.INFINITE_OUT_FOLDER;
  if (!outFolder) {
    throw new Error('agent-context: pass the folder of the package');
  }
  const files = writeDtsHeaders(path.resolve(SOURCE, outFolder));
  console.log(
    `agent-context: the notes for agents are at the top of ${files
      .map((file) => path.relative(SOURCE, file))
      .join(' and ')}`,
  );
}

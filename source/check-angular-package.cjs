/**
 * Guards the build output of @infinite-table/infinite-angular
 * ($INFINITE_OUT_FOLDER, dist-angular by default).
 *
 * Each of these has passed an app's `ng build` and only failed at runtime:
 * - the FESM must contain the literal `ɵɵngDeclare*` calls: when esbuild
 *   escapes them (`ɵ`), the app's Angular linker skips the file and the
 *   app throws "JIT compiler unavailable"
 * - the only bare imports are Angular and rxjs (peer dependencies): anything
 *   else is a dependency the package doesn't declare
 * - the type bundle must have the static Ivy members (`ɵcmp`, `ɵdir`) that
 *   the app's compiler reads to type-check templates, and no React or Vue
 * - every value in the type bundle is exported by the FESM: an app that uses
 *   one that isn't compiles, and reads undefined when it runs
 * - a small Angular consumer (angular-types-check/) compiles in full AOT mode
 *   with strict templates against the built package
 * - the development-only messages (`__DEV_CHECKS__`, which is `ngDevMode`
 *   here) are in the file, and gone once an app's optimized build has defined
 *   `ngDevMode` as false: that only works when the flag is replaced at every
 *   use
 * - the README has the notes for coding agents at the end of its "Coding
 *   agents" section, and index.d.ts starts with them
 *   (build/agent-context.cjs)
 *
 * Runs in `npm run build:angular`, after the README is copied.
 */
const fs = require('fs');
const path = require('path');
const { execFileSync } = require('child_process');
const esbuild = require('esbuild');

const devOnlyStrings = require('./build/dev-only-strings.cjs')({
  angular: true,
});
const { checkAgentContext } = require('./build/agent-context.cjs');

const outFolder = path.resolve(
  __dirname,
  process.env.INFINITE_OUT_FOLDER || 'dist-angular',
);
const fesmFile = path.join(outFolder, 'fesm2022', 'infinite-angular.mjs');
const dtsFile = path.join(outFolder, 'index.d.ts');

const problems = [];

const fesm = fs.readFileSync(fesmFile, 'utf8');

if (fesm.includes('\\u0275')) {
  problems.push(
    'the FESM has escaped `\\u0275` identifiers: the Angular linker will skip it (esbuild needs charset: utf8)',
  );
}
if (!/ɵɵngDeclare(Component|Directive)\(/.test(fesm)) {
  problems.push(
    'the FESM has no ɵɵngDeclareComponent / ɵɵngDeclareDirective call: it was not compiled by ngc in partial mode',
  );
}
if (/ɵɵdefine(Component|Directive)\(/.test(fesm)) {
  problems.push(
    'the FESM has full-compilation ɵɵdefineComponent calls: libraries must be published in partial compilation mode',
  );
}

const ALLOWED_IMPORT = /^(@angular\/|rxjs($|\/))/;
// the imports esbuild left in the bundle (the externals) - from its
// metafile, not by scanning the code (strings contain `import '...'` too)
const metafileFile = path.join(outFolder, 'fesm2022', 'metafile-esm.json');
const importSpecifiers = new Set();
// and the names it exports
const exportedNames = new Set();
if (fs.existsSync(metafileFile)) {
  const metafile = JSON.parse(fs.readFileSync(metafileFile, 'utf8'));
  fs.rmSync(metafileFile);
  for (const output of Object.values(metafile.outputs)) {
    for (const name of output.exports || []) {
      exportedNames.add(name);
    }
    for (const imported of output.imports || []) {
      if (imported.external) {
        importSpecifiers.add(imported.path);
      }
    }
  }
} else {
  problems.push(
    'no esbuild metafile next to the FESM (metafile: true in tsup.angular.config.ts)',
  );
}
const badImports = [...importSpecifiers].filter(
  (specifier) => !ALLOWED_IMPORT.test(specifier),
);
if (badImports.length) {
  problems.push(
    `the FESM imports packages that are not peer dependencies: ${badImports.join(
      ', ',
    )}`,
  );
}

if (/__DEV(_CHECKS)?__/.test(fesm)) {
  problems.push('the FESM still has a build flag (__DEV__ or __DEV_CHECKS__)');
}
// what the Angular CLI does with a library: esbuild, `ngDevMode` defined as
// false in an optimized build
for (const development of [true, false]) {
  const { outputFiles } = esbuild.buildSync({
    entryPoints: [fesmFile],
    bundle: true,
    write: false,
    format: 'esm',
    minify: true,
    logLevel: 'error',
    external: ['@angular/*', 'rxjs', 'rxjs/*'],
    define: development ? {} : { ngDevMode: 'false' },
  });
  for (const text of devOnlyStrings) {
    if (outputFiles[0].text.includes(text) !== development) {
      problems.push(
        development
          ? `the FESM doesn't have "${text}": is it still in the source? (build/dev-only-strings.cjs)`
          : `an optimized app would have the development-only message "${text}" in its bundle`,
      );
    }
  }
}

const dts = fs.readFileSync(dtsFile, 'utf8');
const dtsCode = dts
  .replace(/\/\*[\s\S]*?\*\//g, '')
  .replace(/^\s*\/\/.*$/gm, '');
if (!/static ɵ(cmp|dir):/.test(dtsCode)) {
  problems.push(
    'index.d.ts has no static ɵcmp / ɵdir members: it was not bundled from the ngc declarations',
  );
}
const frameworkLines = dtsCode
  .split('\n')
  .filter(
    (line) =>
      /from\s+['"](react(-dom)?|vue)(\/[^'"]*)?['"]/.test(line) ||
      /\bReact(\$\d+)?\.[A-Za-z]/.test(line),
  );
if (frameworkLines.length) {
  problems.push(
    `index.d.ts references React or Vue:\n${frameworkLines
      .slice(0, 10)
      .map((line) => '    ' + line.trim())
      .join('\n')}`,
  );
}

// a value in the types that the FESM doesn't export: the app compiles, and
// reads undefined when it runs
if (exportedNames.size) {
  const ts = require('typescript');
  const consumerFile = path.join(outFolder, 'values-check.ts');
  fs.writeFileSync(
    consumerFile,
    `import * as grid from './index';\nexport { grid };\n`,
  );
  try {
    const program = ts.createProgram([consumerFile], {
      noEmit: true,
      skipLibCheck: true,
      target: ts.ScriptTarget.ES2022,
      module: ts.ModuleKind.ESNext,
      moduleResolution: ts.ModuleResolutionKind.Bundler,
    });
    const checker = program.getTypeChecker();
    const namespace =
      program.getSourceFile(consumerFile).statements[0].importClause
        .namedBindings.name;
    const missing = checker
      .getPropertiesOfType(
        checker.getTypeOfSymbolAtLocation(
          checker.getSymbolAtLocation(namespace),
          namespace,
        ),
      )
      .map((symbol) => symbol.name)
      .filter((name) => !exportedNames.has(name));
    if (missing.length) {
      problems.push(
        `index.d.ts has values that the FESM doesn't export: ${missing.join(
          ', ',
        )}`,
      );
    }
  } finally {
    fs.rmSync(consumerFile, { force: true });
  }
}

problems.push(...checkAgentContext(outFolder));

if (problems.length) {
  console.error(
    `${path.relative(__dirname, outFolder)} is not a valid Angular package:\n` +
      problems.map((problem) => `  - ${problem}`).join('\n'),
  );
  process.exit(1);
}

const peerImports = [...importSpecifiers].join(', ');
console.log(
  `${path.relative(__dirname, outFolder)}: partial-compiled FESM, ` +
    `peer imports only (${peerImports}), Ivy type declarations, ` +
    'the notes for agents in the README and at the top of the types.',
);

// a consumer app compiled with strict templates against the built package
const consumerDir = path.join(__dirname, 'angular-types-check');
const consumerTsconfig = path.join(consumerDir, 'tsconfig.generated.json');
fs.writeFileSync(
  consumerTsconfig,
  JSON.stringify(
    {
      extends: './tsconfig.json',
      compilerOptions: {
        paths: {
          '@infinite-table/infinite-angular': [dtsFile],
        },
      },
    },
    null,
    2,
  ),
);
try {
  execFileSync(
    path.join(__dirname, 'node_modules', '.bin', 'ngc'),
    ['-p', consumerTsconfig],
    { stdio: 'inherit' },
  );
} catch (err) {
  console.error(
    'The Angular consumer (angular-types-check/consumer.ts) does not compile against the built package',
  );
  process.exit(1);
} finally {
  fs.rmSync(consumerTsconfig, { force: true });
}
console.log(
  'The Angular consumer compiles with strict templates (angular-types-check/consumer.ts).',
);

// Writes the files that tell which version of the docs a site has:
//   - public/version.json   { major, version, archived }, on every site
//   - public/versions.json  the majors that have docs and their sites, on the
//                           latest site only. The older sites read it from
//                           there, so they know about the majors after theirs
//                           (src/utils/docsVersions.ts), and so does the
//                           agent skill.
// Both are gitignored.

import fs from 'node:fs';
import path from 'node:path';

import docsVersion from './docs-version.cjs';

const { version, major, archived, docsVersions, wwwDir } = docsVersion;
const publicDir = path.join(wwwDir, 'public');

const write = (file, value) =>
  fs.writeFileSync(
    path.join(publicDir, file),
    JSON.stringify(value, null, 2) + '\n',
  );

write('version.json', { major, version, archived });

const versionsFile = path.join(publicDir, 'versions.json');
if (archived) {
  fs.rmSync(versionsFile, { force: true });
} else {
  write('versions.json', docsVersions(major));
}

console.log(
  `generate-docs-versions: the docs of ${version}${
    archived ? ', an older major' : ', the latest major'
  }`,
);

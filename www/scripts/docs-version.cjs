// The version of the docs this build makes, for the build scripts
// (next.config.js, generate-llms-docs.js, generate-docs-versions.mjs).
//
// The docs are those of the library in ../source: its version is the one in
// source/package.json. A build with DOCS_ARCHIVED_MAJOR=<major> is the site of
// an older major (CI sets it on the branch v<major>): it must be that major.

const path = require('path');

const config = require('../docsVersions.json');
const { version } = require('../../source/package.json');

const major = Number(version.split('.')[0]);

const archivedMajor = process.env.DOCS_ARCHIVED_MAJOR || '';
if (archivedMajor && Number(archivedMajor) !== major) {
  throw new Error(
    `DOCS_ARCHIVED_MAJOR is ${archivedMajor}, but the docs are for ${version} (source/package.json)`,
  );
}
const archived = archivedMajor !== '';

/** `https://infinite-table.com` for the latest major, `https://v11.infinite-table.com` for 11. */
function originOfMajor(of, latest) {
  return of === latest
    ? config.latestOrigin
    : `https://${config.archiveHost.replace('{major}', String(of))}`;
}

/** The majors that have docs, newest first, with their sites. */
function docsVersions(latest) {
  const versions = [];
  for (let of = latest; of >= config.firstMajor; of--) {
    versions.push({ major: of, url: originOfMajor(of, latest) });
  }
  return { latest, versions };
}

module.exports = {
  config,
  /** '12.1.0' */
  version,
  /** 12 */
  major,
  /** whether this is the site of an older major */
  archived,
  /** the address of this site */
  siteOrigin: archived ? originOfMajor(major, major + 1) : config.latestOrigin,
  latestOrigin: config.latestOrigin,
  originOfMajor,
  docsVersions,
  wwwDir: path.resolve(__dirname, '..'),
};

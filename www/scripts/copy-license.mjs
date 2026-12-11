#!/usr/bin/env node
// Writes content/eula.page.md, the End User License Agreement page, from
// ../source/LICENSE.md (the license the packages ship with).
//
// The license's table of contents is written for GitHub (doctoc): its links
// use GitHub's heading ids (`#11-definitions` for `### 1.1 Definitions`).
// The site makes its ids in another way (`#1-1-definitions`, see
// components/Heading.tsx), so the links of the table of contents are
// rewritten to the site's ids of the headings they name.
import fs from 'node:fs';
import path from 'node:path';

import { getHashForText } from '../src/utils/getMarkdownHeadings.ts';
import { toHashUrl } from '../src/utils/toHashUrl.ts';

const WWW_DIR = path.resolve(import.meta.dirname, '..');
const SOURCE = path.join(WWW_DIR, '../source/LICENSE.md');
const TARGET = path.join(WWW_DIR, 'content/eula.page.md');

const siteId = (text) => toHashUrl(getHashForText(text));

// one-line HTML comments, as the doctoc markers are
const license = fs
  .readFileSync(SOURCE, 'utf8')
  .replace(/<!--.*-->/g, '')
  .replace(/\n+$/, '');

// the site's id of each heading, by the heading's text
const headings = new Map();
for (const [, text] of license.matchAll(/^#{1,6}\s+(.+?)\s*$/gm)) {
  if (!headings.has(text)) {
    headings.set(text, siteId(text));
  }
}

let rewritten = 0;
const body = license.replace(
  /\[([^\]]+)\]\(#([^)\s]+)\)/g,
  (link, text, anchor) => {
    const id = headings.get(text);
    if (!id || id === anchor) {
      return link;
    }
    rewritten++;
    return `[${text}](#${id})`;
  },
);

fs.writeFileSync(
  TARGET,
  `---\ntitle: End User License Agreement\n---\n${body}\n`,
);
console.log(
  `copy-license: wrote ${path.relative(WWW_DIR, TARGET)} (${rewritten} links of the table of contents point at the site's heading ids)`,
);

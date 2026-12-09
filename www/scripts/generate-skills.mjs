// Publishes the agent skills of ../../skills on the site, where
// `npx skills add https://infinite-table.com` looks for them:
//   - public/.well-known/skills/index.json   the list, with each skill's files
//   - public/.well-known/skills/<skill>/...  the files
//
// Runs after generate-llms-docs, and fails when a skill names a docs page that
// doesn't exist. The generated files are gitignored.
import fs from 'node:fs';
import path from 'node:path';

const WWW = path.dirname(import.meta.dirname);
const SKILLS = path.join(WWW, '../skills');
const PUBLIC = path.join(WWW, 'public');
const OUT = path.join(PUBLIC, '.well-known/skills');

const SITE = 'https://infinite-table.com/';

/** The `name` and the `description`, which agents choose a skill by. */
function readFrontmatter(skill, markdown) {
  const frontmatter = markdown.match(/^---\n([^]*?)\n---\n/)?.[1] ?? '';
  const name = frontmatter.match(/^name: (.+)$/m)?.[1];
  const quoted = frontmatter.match(/^description: (".+")$/m)?.[1];
  const description = quoted && JSON.parse(quoted);
  if (name !== skill) {
    throw new Error(`skills/${skill}/SKILL.md: the name is "${name}"`);
  }
  // the limit of the skill format
  if (!description || description.length > 1024) {
    throw new Error(
      `skills/${skill}/SKILL.md: the description needs quotes and 1 to 1024 characters`,
    );
  }
  return { name, description };
}

/** The docs files a skill names, in its links, commands and tables. */
function findPages(markdown) {
  const links = [
    ...markdown.matchAll(
      /https:\/\/infinite-table\.com\/([\w/.-]+\.(?:md|txt))/g,
    ),
  ].map(([, file]) => file);
  // "| dates | `working-with-data/handling-dates.md` |": under docs/learn
  const inTable = markdown
    .split('\n')
    .filter((line) => line.startsWith('| '))
    .flatMap((line) => [...line.matchAll(/`([\w/-]+\.md)`/g)])
    .map(([, file]) => `docs/learn/${file}`);
  return [...links, ...inTable];
}

const skills = fs
  .readdirSync(SKILLS)
  .filter((name) => fs.existsSync(path.join(SKILLS, name, 'SKILL.md')));

fs.rmSync(OUT, { recursive: true, force: true });

const index = skills.map((skill) => {
  const folder = path.join(SKILLS, skill);
  const files = fs
    .readdirSync(folder, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile() && !entry.name.startsWith('.'))
    .map((entry) =>
      path
        .relative(folder, path.join(entry.parentPath, entry.name))
        .split(path.sep)
        .join('/'),
    )
    .sort((a, b) =>
      a === 'SKILL.md' ? -1 : b === 'SKILL.md' ? 1 : a < b ? -1 : 1,
    );

  for (const file of files) {
    const markdown = fs.readFileSync(path.join(folder, file), 'utf8');
    const missing = findPages(markdown).filter(
      (page) => !fs.existsSync(path.join(PUBLIC, page)),
    );
    if (missing.length) {
      throw new Error(
        `skills/${skill}/${file} names pages that don't exist: ${missing
          .map((page) => SITE + page)
          .join(', ')}`,
      );
    }
    fs.mkdirSync(path.dirname(path.join(OUT, skill, file)), {
      recursive: true,
    });
    fs.copyFileSync(path.join(folder, file), path.join(OUT, skill, file));
  }
  const skillFile = fs.readFileSync(path.join(folder, 'SKILL.md'), 'utf8');
  return { ...readFrontmatter(skill, skillFile), files };
});

fs.writeFileSync(
  path.join(OUT, 'index.json'),
  `${JSON.stringify({ skills: index }, null, 2)}\n`,
);
console.log(
  `generate-skills: wrote ${index.map(({ name }) => name).join(', ')}`,
);

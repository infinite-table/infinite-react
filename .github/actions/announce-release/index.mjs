// Announces a release to the team chat. No dependencies, so nothing has to be built.

const input = (name) => (process.env[`INPUT_${name.toUpperCase()}`] ?? '').trim();
const words = (text) => text.split(/\s+/).filter(Boolean);

const { GITHUB_API_URL, GITHUB_REPOSITORY, GITHUB_REF_NAME, GITHUB_SHA } = process.env;
const { GITHUB_SERVER_URL, GITHUB_RUN_ID } = process.env;
const TIMEOUT_MS = 30_000;

/** Null when GitHub doesn't have it. */
async function github(path, accept = 'application/vnd.github+json') {
  const res = await fetch(`${GITHUB_API_URL}/repos/${GITHUB_REPOSITORY}${path}`, {
    headers: { accept, authorization: `Bearer ${input('github-token')}` },
    signal: AbortSignal.timeout(TIMEOUT_MS),
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GitHub answered with HTTP ${res.status} for ${path}`);
  return accept.includes('raw') ? res.text() : res.json();
}

function fillIn(place, version) {
  const [major, minor] = version.split('.');
  return place
    .replaceAll('{version}', version)
    .replaceAll('{major}', major)
    .replaceAll('{minor}', minor);
}

/** What a changelog says below the heading of a version. */
function sectionOf(text, version) {
  const lines = text.split(/\r?\n/);
  const levelOf = (line) => /^(#{1,6})\s/.exec(line)?.[1].length ?? 0;
  const isVersion = (line) =>
    line.split(/[\s[\]()]+/).some((word) => word === version || word === `v${version}`);
  const start = lines.findIndex((line) => levelOf(line) > 0 && isVersion(line));
  if (start < 0) return null;
  const level = levelOf(lines[start]);
  const rest = lines.slice(start + 1);
  const end = rest.findIndex((line) => levelOf(line) > 0 && levelOf(line) <= level);
  return (end < 0 ? rest : rest.slice(0, end)).join('\n').trim() || null;
}

async function readNotes(version) {
  const file = input('notes-file');
  if (!file) return null;
  const path = fillIn(file, version).split('/').map(encodeURIComponent).join('/');
  // The tip of the branch: the notes are sometimes pushed right after the release commit.
  const text = await github(
    `/contents/${path}?ref=${encodeURIComponent(GITHUB_REF_NAME)}`,
    'application/vnd.github.raw+json',
  );
  if (!text) return null;
  return file.includes('{version}') ? text : sectionOf(text, version);
}

/** Orders versions. A canary is older than the version it leads to. */
function compareVersions(a, b) {
  const parse = (version) => {
    const [core, canary] = version.split('-canary.');
    return [...core.split('.').map(Number), canary === undefined ? Infinity : Number(canary)];
  };
  const [left, right] = [parse(a), parse(b)];
  const i = left.findIndex((part, index) => part !== right[index]);
  return i < 0 ? 0 : left[i] < right[i] ? -1 : 1;
}

/** What was committed since the version before: for a stable one, since the last stable one. */
async function readCommits(version) {
  const prefix = input('tag-prefix');
  if (!prefix) return {};
  const refs = (await github(`/git/matching-refs/tags/${encodeURIComponent(prefix)}`)) ?? [];
  const isStable = !version.includes('-');
  const previous = refs
    .map(({ ref }) => ref.slice(`refs/tags/${prefix}`.length))
    .filter((known) => /^\d+\.\d+\.\d+(-canary\.\d+)?$/.test(known))
    .filter((known) => !(isStable && known.includes('-')))
    .filter((known) => compareVersions(known, version) < 0)
    .sort(compareVersions)
    .at(-1);
  if (!previous) return {};

  const base = `${prefix}${previous}`;
  const range = `${encodeURIComponent(base)}...${GITHUB_SHA}`;
  const commits = [];
  for (let page = 1; page <= 5; page += 1) {
    const found = (await github(`/compare/${range}?per_page=100&page=${page}`))?.commits ?? [];
    commits.push(...found);
    if (found.length < 100) break;
  }

  const paths = words(input('paths'));
  const there = new Set();
  for (const path of paths) {
    const query = new URLSearchParams({ sha: GITHUB_SHA, path, per_page: '100' });
    for (const { sha } of (await github(`/commits?${query}`)) ?? []) there.add(sha);
  }
  // Such as "release version canary", "24.1.0" and "package@24.1.0"
  const isBookkeeping = /^(release\b|v?\d+\.\d+\.\d+|@?[\w/-]+@\d+\.\d+)/i;
  return {
    commits: commits
      .filter(({ sha, parents }) => parents.length < 2 && (paths.length === 0 || there.has(sha)))
      .map(({ commit }) => commit.message.split('\n')[0].trim().slice(0, 500))
      .filter((subject) => subject && !isBookkeeping.test(subject))
      .reverse(),
    commitsUrl: `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/compare/${range}`,
  };
}

/** The release is announced without what can't be read. */
const orNothing = (what, promise) =>
  promise.catch((err) => {
    console.log(`::warning::The ${what} could not be read: ${err.message}`);
    return null;
  });

async function announce() {
  const url = input('url');
  const token = input('token');
  if (!url || !token) {
    console.log('::warning::RELEASE_NEWS_URL or RELEASE_NEWS_TOKEN is not set: the release is not announced');
    return;
  }
  const version = input('version');
  const notes = await orNothing('release notes', readNotes(version));
  const changes = await orNothing('commits', readCommits(version));
  const notesUrl = input('notes-url');
  const body = JSON.stringify({
    product: input('product'),
    version,
    tag: input('tag'),
    packages: words(input('packages')),
    notes,
    notesUrl: notes && notesUrl ? fillIn(notesUrl, version) : null,
    ...changes,
    runUrl: `${GITHUB_SERVER_URL}/${GITHUB_REPOSITORY}/actions/runs/${GITHUB_RUN_ID}`,
  });

  // The same version is only announced once, so trying again is safe.
  for (let attempt = 1; ; attempt += 1) {
    const problem = await fetch(url, {
      method: 'POST',
      headers: { authorization: `Bearer ${token}`, 'content-type': 'application/json' },
      body,
      // A redirect leads to a sign-in page, which must not count as success.
      redirect: 'manual',
      signal: AbortSignal.timeout(TIMEOUT_MS),
    }).then(
      async (res) => (res.ok ? null : `HTTP ${res.status} ${(await res.text()).slice(0, 300)}`),
      (err) => err.message,
    );
    if (!problem) break;
    if (attempt === 4) throw new Error(`The release was not announced: ${problem}`);
    await new Promise((resolve) => setTimeout(resolve, attempt * 5_000));
  }
  console.log(`Announced ${input('product')} ${version} (${input('tag')})`);
}

announce().catch((err) => {
  console.log(`::error::${err.message}`);
  process.exitCode = 1;
});

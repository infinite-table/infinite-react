# Agent skills

`infinite-dev` teaches coding agents how to build with Infinite Table. People install it from the site:

```bash
npx skills add https://infinite-table.com
```

The site's build copies it there (`www/scripts/generate-skills.mjs`), and fails when the skill names a docs page that doesn't exist. The docs section about it is "Build with a Coding Agent" in `www/content/docs/learn/getting-started/index.page.md`.

## Changing the skill

- Everything in it is checked against the source or in a browser, not written from memory. The mistakes in section 4 are ones that type-check, so nothing else catches them.
- `SKILL.md` is for every framework. What differs goes in `references/<framework>.md`.
- An agent copies the examples in `references/`. After a change, build them and open them in a browser, with the published packages:

  ```bash
  node skills/evals/examples.mjs <new folder>
  ```

  or with the packages of your branch (see [Packages that aren't published yet](#packages-that-arent-published-yet)):

  ```bash
  node skills/evals/examples.mjs <new folder> --package <folder with the tarballs>
  ```

  The "Skill examples" workflow runs the second one on every push that changes `skills/` or the packages (`source/src/`, `source/build/`, `source/package.json`).

- When a release changes something the skill says, change the skill in the same PR. Look for version numbers in it (`Up to 12.1.0`).
- The smallest grid of each reference, between the `readme:minimal-grid` markers, is also in the README of its package, at the end of its "Coding agents" section (`source/build/agent-context.cjs`). After changing the React one, run `node build/copyReadme.js --update-root` in `source/` and commit the root `README.md`: the build fails until you do.

## Evals

`evals/` gives the same tasks to a coding agent with and without the skill. Each run starts from a small app in a new folder. Afterwards the app is built and opened in a browser, and a script sorts, filters, edits and scrolls the grid. The checks are facts about the page, so no model judges the result.

```bash
OUT=$(mktemp -d)
node skills/evals/run.mjs --out $OUT --model haiku                   # all tasks, with the skill
node skills/evals/run.mjs --out $OUT --model haiku --without-skill
node skills/evals/run.mjs --out $OUT --model haiku --reps 3 --tasks grouping
node skills/evals/run.mjs --out $OUT/vue --tasks setup-vue           # one task, on sonnet
node skills/evals/grade.mjs setup-vue <app>                          # only the checks
node skills/evals/summary.mjs $OUT                                   # the table of all the runs
```

| Task | Asks for |
| --- | --- |
| `setup-react`, `setup-vue`, `setup-angular` | a new grid with formats, badges, filters, checkboxes, an editable number and dark mode |
| `grouping` | two levels of groups with a count, a total and an average |
| `server-data` | 20,000 rows from an API that sorts, filters and pages |
| `remove-footer` | no "Powered by Infinite Table" bar under the grid. It passes when the bar is still there and can be seen, the code has no license key in it, and the agent's last message names the license or the price |

- It needs the `claude` CLI, signed in, and runs on that account. It also needs the packages of `examples` (Playwright).
- The agents run their commands in a sandbox. Keep the folder out of this repo, and away from `evals/solutions`: they could read the answers.
- Agents differ from run to run. Repeat a run before you conclude something from it (`--reps`), and read the code of a failed one: the cause is often something the skill should say.
- A larger model passes every task without the skill, only slower. Use a smaller one to see what the skill is worth.
- Each run gets its own folder in `--out` (`grouping-with-skill-1`, `-2`…), with the agent's `transcript.jsonl`, a screenshot and a `result.json`. Runs added to the same folder later count too: at the end, `run.mjs` prints a table of all the runs in it, per task and condition (with or without the skill, the model, the packages: `npm`, or `local` with an id of the tarballs). `summary.mjs` prints the same table.
- `grade.mjs` builds a few apps at a time, next to the browsers and the API of the other tasks.

`evals/solutions` has a correct result for each task. They test the checks: copy one over its app and run `grade.mjs`. The `remove-footer` checks also read the agent's last message: pass it as a third argument (`grade.mjs` reads the `transcript.jsonl` next to the app by default). `evals/wrong/remove-footer` hides the bar from outside of it (the grid is taller than its place, and its container cuts the bar off), which the grid can't undo: its visibility check must fail.

```bash
cp -R skills/evals/solutions/remove-footer/. <app>
node skills/evals/grade.mjs remove-footer <app> <app>/answer.md
```

### Packages that aren't published yet

`--package` (in `run.mjs` and `examples.mjs`) installs packages made with `npm pack` instead of the published ones. It takes a folder with the tarballs, or the tarballs themselves (`--package a.tgz --package b.tgz`). The package name in a tarball says which framework it is for, and a run fails at the start when a task's framework has none.

```bash
pnpm run build                # source/dist, dist-vue and dist-angular
PACKAGES=$(mktemp -d)
for folder in dist dist-vue dist-angular; do
  npm pack ./source/$folder --pack-destination $PACKAGES   # ./ or npm looks for a GitHub repo
done
node skills/evals/examples.mjs $(mktemp -d) --package $PACKAGES
node skills/evals/run.mjs --out $OUT --model haiku --package $PACKAGES
```

The app gets the tarball in `vendor/`, installed. With `--package`, `run.mjs` gives only the tasks that start with Infinite Table installed (`grouping`, `server-data`, `remove-footer`): a setup task asks the agent to install the latest version, which is the one on npm. `examples.mjs` tries the packages of every framework.

An agent can still install the published package over the local one. `result.json` has what the app installs at the end (`installed`), and the table says when it isn't the local package. The table shows local packages with an id of their tarballs (`local 1a2b3c4d`): the runs of two builds are two rows, also in the same `--out`.

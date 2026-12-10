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

- When a release changes something the skill says, change the skill in the same PR. Look for version numbers in it (`Up to 12.1.0`).
- The smallest grid of each reference, between the `readme:minimal-grid` markers, is also in the README of its package, under "Using Infinite Table (read this first)" (`source/build/agent-context.cjs`). After changing the React one, run `node build/copyReadme.js --update-root` in `source/` and commit the root `README.md`: the build fails until you do.

## Evals

`evals/` gives the same tasks to a coding agent with and without the skill. Each run starts from a small app in a new folder. Afterwards the app is built and opened in a browser, and a script sorts, filters, edits and scrolls the grid. The checks are facts about the page, so no model judges the result.

```bash
OUT=$(mktemp -d)
node skills/evals/run.mjs --out $OUT --model haiku                   # all tasks, with the skill
node skills/evals/run.mjs --out $OUT --model haiku --without-skill
node skills/evals/run.mjs --out $OUT/vue --tasks setup-vue           # one task, on sonnet
node skills/evals/grade.mjs setup-vue <app>                          # only the checks
```

| Task | Asks for |
| --- | --- |
| `setup-react`, `setup-vue`, `setup-angular` | a new grid with formats, badges, filters, checkboxes, an editable number and dark mode |
| `grouping` | two levels of groups with a count, a total and an average |
| `server-data` | 20,000 rows from an API that sorts, filters and pages |

- It needs the `claude` CLI, signed in, and runs on that account. It also needs the packages of `examples` (Playwright).
- The agents run their commands in a sandbox. Keep the folder out of this repo, and away from `evals/solutions`: they could read the answers.
- Agents differ from run to run. Repeat a run before you conclude something from it, and read the code of a failed one: the cause is often something the skill should say.
- A larger model passes every task without the skill, only slower. Use a smaller one to see what the skill is worth.

`evals/solutions` has a correct result for each task. They test the checks: copy one over its app and run `grade.mjs`.

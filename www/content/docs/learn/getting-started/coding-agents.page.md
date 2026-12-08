---
title: Coding Agents
description: Use Infinite Table with Claude Code, Cursor, Codex and other coding agents - with an agent skill, and the docs as Markdown.
vue: true
angular: true
---

Coding agents like Claude Code, Cursor and Codex can build with Infinite Table. They do it better with our agent skill, and with docs that they can read.

## The Skill

A [skill](https://agentskills.io) is a set of instructions that an agent loads when a task needs it. Add ours, `infinite-dev`, to your project:

```bash
npx skills add https://infinite-table.com
```

The command asks which agents you use, and copies the skill into the folders that they read. Commit the files, so the agents of your whole team have them. `npx skills update` gets the latest version of the skill.

The skill is for React, Vue and Angular. It has:

- a complete grid to start from, for your framework
- where to look things up: the types of the version you have installed, and these docs
- the mistakes that compile but don't work, like a grid without a height or numbers that sort as text
- what to check before the work is done

You don't have to name the skill. The agent loads it when you ask for something with Infinite Table:

```text
Show the orders in an Infinite Table grid, grouped by country. Each group shows the total of its amounts.
```

## The Docs as Markdown

Every page of these docs is also a Markdown file, with the code of its demos. At the top of a page, **Copy as Markdown** copies it, to paste into your chat, and the link next to it opens the file.

An index of all the pages, for agents that look for one:

- React: [infinite-table.com/llms.txt](https://infinite-table.com/llms.txt)
- Vue: [infinite-table.com/vue/llms.txt](https://infinite-table.com/vue/llms.txt)
- Angular: [infinite-table.com/angular/llms.txt](https://infinite-table.com/angular/llms.txt)

## Without the Skill

If your agent doesn't support skills, add this to the file with your project's instructions, like `AGENTS.md`:

<FrameworkContent framework="react">

```md
This project uses Infinite Table, the data grid in `@infinite-table/infinite-react`.
Before you write code for it:

- read the types you need in `node_modules/@infinite-table/infinite-react/index.d.ts`
- find the page for your task in https://infinite-table.com/llms.txt and read it
```

</FrameworkContent>

<FrameworkContent framework="vue">

```md
This project uses Infinite Table, the data grid in `@infinite-table/infinite-react`.
Before you write code for it:

- read the types you need in `node_modules/@infinite-table/infinite-react/index.d.ts`
- find the page for your task in https://infinite-table.com/vue/llms.txt and read it
```

</FrameworkContent>

<FrameworkContent framework="angular">

```md
This project uses Infinite Table, the data grid in `@infinite-table/infinite-react`.
Before you write code for it:

- read the types you need in `node_modules/@infinite-table/infinite-react/index.d.ts`
- find the page for your task in https://infinite-table.com/angular/llms.txt and read it
```

</FrameworkContent>

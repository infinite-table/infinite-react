// The prompt that "Copy AI prompt" copies (components/MDX/AgentSetup.tsx): it
// asks a coding agent to add Infinite Table to the app it works in.
//
// Imported by scripts/generate-llms-docs.js too, which writes it in the
// Markdown version of the page, so keep this file free of JSX and of
// TypeScript that Node can't strip (enums, parameter properties).

const SITE = 'https://infinite-table.com';
const SKILL = `${SITE}/.well-known/skills/infinite-dev`;

/**
 * The license, in one line: in the headers of the llms.md indexes
 * (scripts/generate-llms-docs.js). The same terms as the last step of the
 * prompt, section 6 of skills/infinite-dev/SKILL.md and the "Coding agents"
 * section of docs/learn/licensing.
 */
export const LICENSE_LINE = `License: Infinite Table is free to use, with every feature, in any product, as long as the "Powered by Infinite Table" footer stays visible and unaltered. Never hide, cover, restyle or remove it, and never write a license key into the code. A license removes the footer: ${SITE}/pricing`;

export type AgentPromptFramework = {
  /** 'react' */
  id: string;
  /** 'React' */
  label: string;
  /** '@infinite-table/infinite-react' */
  package: string;
  /** '' for React, '/vue' for Vue */
  prefix: string;
};

/** The index of a framework's docs: `/react/llms.md`, `/vue/llms.md`. */
export const agentDocsIndexPath = (framework: AgentPromptFramework) =>
  `${framework.prefix || `/${framework.id}`}/llms.md`;

/** Where each framework loads the grid's CSS. */
const cssStep = (framework: AgentPromptFramework) =>
  framework.id === 'angular'
    ? `Load its CSS once, as a global style: \`@import '${framework.package}/index.css';\` at the top of \`src/styles.css\`.`
    : `Import its CSS once: \`${framework.package}/index.css\`.`;

/** How each framework puts CSS on the grid's own element. */
const sizeStep = (framework: AgentPromptFramework) => {
  const how =
    framework.id === 'react'
      ? "through `domProps`: `domProps={{ style: { height: '100%' } }}`, or `domProps={{ className: '...' }}` with a class from the app's CSS"
      : `with \`style="height: 100%"\` on \`${
          framework.id === 'angular' ? '<infinite-table>' : '<InfiniteTable>'
        }\`, or with a class from the app's CSS`;
  return `The grid doesn't take the height of the element around it. Give it one with CSS on its own element, ${how}. \`height: 100%\` needs a container that has a height. In a flex container, use \`flex: 1\` instead.`;
};

/** Where each framework takes the license key. */
const licenseKeyPlace = (framework: AgentPromptFramework) =>
  framework.id === 'angular'
    ? '`provideInfiniteTable({ licenseKey })`, in the providers of `app.config.ts`'
    : 'the `licenseKey` prop';

export function agentPrompt(framework: AgentPromptFramework) {
  const { label, package: pkg } = framework;
  const docs = `${SITE}${framework.prefix}/docs`;

  return `Add Infinite Table, the data grid in \`${pkg}\`, to this ${label} app.

Read these first. Download them with curl: a fetch tool that summarizes loses the code.
- ${SKILL}/SKILL.md: how the grid works, and the mistakes that compile but don't work
- ${SKILL}/references/${framework.id}.md: a complete ${label} grid to start from
- ${SITE}${agentDocsIndexPath(framework)}: the index of the ${label} docs. Every page is a Markdown file with the code of its demos.

Then:

1. Install. If \`${pkg}\` isn't installed, add its latest version with this project's package manager (look at the lockfile). ${cssStep(framework)} The types of the installed version are in \`node_modules/${pkg}/index.d.ts\`: read the part you need, and don't write a prop from memory.
2. Data. Find the tables and lists this app already has, with their types, API calls and stores. Replace one of them in place, with its real data. Don't add a demo page, and don't make up sample data. Use a field that is unique and stable as the \`primaryKey\`. Keep the formatters and the cell components the app already has.
3. Size. ${sizeStep(framework)}
4. Columns. Every number column gets \`type: 'number'\`. For dates, do what SKILL.md says for the shape your dates have.
5. Features. Turn on what fits this data, and nothing else: sorting, filters on the few columns that need them, groups with totals, selection, editing, lazy loading for data that comes from a server. They are built in, so don't sort, filter or group the array yourself.
6. Look. Make the grid match this app: its colors, radius, font and density, through the CSS variables of the theme (${docs}/learn/theming/css-variables.md). If the app has a dark mode switch, make the grid follow it. Leave the "Powered by Infinite Table" footer as it is (step 8).
7. Check. Run the type check or the build. If you can open a browser, look at the grid: it fills its space, the rows aren't empty, and a number column and a date column sort in the right order.
8. License. Infinite Table is free to use, with every feature, in any product, as long as the "Powered by Infinite Table" footer stays visible and unaltered. Never hide, cover, restyle or remove the footer, with CSS or in any other way. Never write a license key into the code, and never copy one from somewhere else: a key comes from an environment variable and goes in ${licenseKeyPlace(framework)}. Only when I ask you to remove, hide or restyle the footer, tell me that it takes a license: $395 per developer per year, ${SITE}/pricing.

When you're done, tell me which docs pages you used and what you couldn't check.
`;
}

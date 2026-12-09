'use client';
import * as React from 'react';

import { IconCheck } from '../icons/IconCheck';
import { IconCopy } from '../icons/IconCopy';
import { IconNewPage } from '../icons/IconNewPage';

const SKILL_COMMAND = 'npx skills add https://infinite-table.com';

/** Copies `text`, and says for 2 seconds that it did. */
function useCopy(text: string, onFail?: () => void) {
  const [copied, setCopied] = React.useState(false);
  const timeout = React.useRef<ReturnType<typeof setTimeout> | null>(null);

  React.useEffect(
    () => () => {
      if (timeout.current) clearTimeout(timeout.current);
    },
    [],
  );

  const copy = React.useCallback(async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // no clipboard (an insecure page, a refused permission)
      onFail?.();
      return;
    }
    setCopied(true);
    if (timeout.current) clearTimeout(timeout.current);
    timeout.current = setTimeout(() => setCopied(false), 2000);
  }, [text, onFail]);

  return { copied, copy };
}

/**
 * `<AgentSetup />` in a docs page: what a coding agent needs to build with
 * Infinite Table, for the page's framework. The prompt (utils/agentPrompt.ts),
 * the skill's install command and the index of the docs as Markdown.
 */
export function AgentSetup(props: {
  /** 'React' */
  label: string;
  prompt: string;
  /** '/react/llms.md' */
  docsIndexPath: string;
}) {
  const { label, prompt, docsIndexPath } = props;
  const [promptOpen, setPromptOpen] = React.useState(false);
  const promptId = React.useId();

  // without a clipboard, show the prompt so it can be selected
  const showPrompt = React.useCallback(() => setPromptOpen(true), []);
  const promptCopy = useCopy(prompt, showPrompt);
  const skillCopy = useCopy(SKILL_COMMAND);
  const docsCopy = useCopy(`https://infinite-table.com${docsIndexPath}`);

  return (
    <section className="docs-agent" aria-label="Set up your coding agent">
      <div className="docs-agent__main">
        <div className="docs-agent__eyebrow">
          <span>For coding agents</span>
          <span className="docs-agent__agents">
            Claude Code · Cursor · Codex · Copilot
          </span>
        </div>
        <div className="docs-agent__title">Let your agent add the grid</div>
        <div className="docs-agent__text">
          One prompt, for your {label} app. Your agent installs Infinite Table,
          finds a table your app already has and replaces it with a grid on
          your real data, with the features that fit it and the look of your
          app.
        </div>
        <div className="docs-agent__actions">
          <button
            type="button"
            className="site-key site-key--primary site-key--lg"
            onClick={promptCopy.copy}
          >
            {promptCopy.copied ? <IconCheck size={12} /> : <IconCopy size={12} />}
            {/* both labels take the width of the longer one */}
            <span className="docs-agent__swap">
              <span aria-hidden={promptCopy.copied}>Copy AI prompt</span>
              <span aria-hidden={!promptCopy.copied}>Copied</span>
            </span>
          </button>
          <button
            type="button"
            className="site-key site-key--lg"
            aria-expanded={promptOpen}
            aria-controls={promptId}
            onClick={() => setPromptOpen((open) => !open)}
          >
            {promptOpen ? 'Hide the prompt' : 'Read the prompt'}
          </button>
        </div>
        <pre
          id={promptId}
          className="docs-agent__prompt"
          hidden={!promptOpen}
          tabIndex={promptOpen ? 0 : undefined}
        >
          {prompt}
        </pre>
      </div>

      <dl className="docs-agent__rows">
        <div className="docs-agent__row">
          <dt>Skill</dt>
          <dd>
            <span className="docs-agent__dollar" aria-hidden>
              $
            </span>
            {SKILL_COMMAND}
          </dd>
          <button
            type="button"
            className="site-key site-key--sm"
            onClick={skillCopy.copy}
            aria-label="Copy the command that adds the skill"
          >
            {skillCopy.copied ? <IconCheck size={12} /> : <IconCopy size={12} />}
            {skillCopy.copied ? 'Copied' : 'Copy'}
          </button>
        </div>
        <div className="docs-agent__row">
          <dt>Docs</dt>
          <dd>
            infinite-table.com{docsIndexPath}
            <span className="docs-agent__note">
              the {label} docs as Markdown
            </span>
          </dd>
          <span className="docs-agent__row-actions">
            {/* a file, not a page: a plain link */}
            <a
              className="site-key site-key--sm"
              href={docsIndexPath}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={`Open the index of the ${label} docs as Markdown`}
            >
              <IconNewPage />
              Open
            </a>
            <button
              type="button"
              className="site-key site-key--sm"
              onClick={docsCopy.copy}
              aria-label={`Copy the address of the ${label} docs as Markdown`}
            >
              {docsCopy.copied ? <IconCheck size={12} /> : <IconCopy size={12} />}
              {docsCopy.copied ? 'Copied' : 'Copy'}
            </button>
          </span>
        </div>
      </dl>
    </section>
  );
}

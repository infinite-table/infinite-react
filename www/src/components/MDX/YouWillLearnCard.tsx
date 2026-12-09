import NextLink from 'next/link';
import * as React from 'react';

interface YouWillLearnCardProps {
  title: string;
  path: string;
  inline?: boolean;
  buttonLabel?: string;
  newTab?: boolean;
  /** Shown next to the button, e.g. "React only for now". */
  notice?: React.ReactNode;
  children: React.ReactNode;
}

function YouWillLearnCard({
  title,
  path,
  children,
  inline,
  newTab,
  buttonLabel,
  notice,
}: YouWillLearnCardProps) {
  return (
    <div
      className={`${
        inline ? 'inline-flex' : 'flex'
      } flex-col h-full bg-darkcustom shadow-inner justify-between rounded-lg pb-8 p-6 xl:p-8`}
    >
      <div>
        <h4 className="font-bold text-2xl leading-tight">{title}</h4>
        <div className="my-4">{children}</div>
      </div>
      <div>
        {/* the same key as "Read the prompt" in AgentSetup (styles/keys.css) */}
        <NextLink
          href={path}
          target={newTab ? '_blank' : '_self'}
          className="site-key site-key--lg mt-1"
          aria-label={title}
        >
          {buttonLabel ?? 'Read More'} →
        </NextLink>
        {notice ? <span className="ml-3">{notice}</span> : null}
      </div>
    </div>
  );
}

export default YouWillLearnCard;

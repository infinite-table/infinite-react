import * as React from 'react';
import { useEffect, useState } from 'react';

import { appPathname, HOME_TITLE, withBasePath } from './frameworkLinkShared';

/**
 * The "home" link of the bottom right bar (PageDevChrome): to the test pages
 * index of the app. Not on the index itself, and hidden under automation.
 */
export const HomeLink: React.FC = () => {
  const [href, setHref] = useState<string | null>(null);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && (navigator as any).webdriver) {
      return;
    }
    setHref(appPathname() === '/' ? null : withBasePath('/'));
  }, []);

  if (!href) {
    return null;
  }
  return (
    <a
      href={href}
      data-testid="infinite-page-home-link"
      title={HOME_TITLE}
      aria-label={HOME_TITLE}
      className="ex-chrome-item ex-chrome-icon"
    >
      ⌂
    </a>
  );
};

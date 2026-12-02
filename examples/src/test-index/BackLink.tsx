import * as React from 'react';
import { useEffect, useState } from 'react';

import { appPathname, parentFolders, withBasePath } from './frameworkLinkShared';

/**
 * The closest folder above the page that has an index page. Next.js has no
 * list of them in the browser, so the folders are asked for, closest first:
 * a folder without an index.page.tsx answers 404.
 */
const findParentIndex = async (pathname: string): Promise<string | null> => {
  const folders = parentFolders(pathname);
  for (const folder of folders) {
    if (folder === '/') {
      return folder;
    }
    try {
      const response = await fetch(withBasePath(folder), { method: 'HEAD' });
      if (response.ok) {
        return folder;
      }
    } catch {}
  }
  return folders.length ? '/' : null;
};

/**
 * The "back" link of the bottom right bar (PageDevChrome): to the closest
 * folder above the page that has an index. Hidden under automation
 * (Playwright), so it never interferes with the tests.
 */
export const BackLink: React.FC<{ embedded?: boolean }> = () => {
  const [parentHref, setParentHref] = useState<string | null>(null);

  useEffect(() => {
    if (typeof navigator !== 'undefined' && (navigator as any).webdriver) {
      return;
    }
    let cancelled = false;
    // the parent folder in the app, with the /react base path of dev
    findParentIndex(appPathname()).then((parent) => {
      if (!cancelled) {
        setParentHref(parent === null ? null : withBasePath(parent));
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  if (!parentHref) {
    return null;
  }

  return (
    <a
      href={parentHref}
      data-testid="infinite-page-back-link"
      title={`Back to ${parentHref}`}
      aria-label={`Back to ${parentHref}`}
      className="ex-chrome-item ex-chrome-icon"
    >
      ←
    </a>
  );
};

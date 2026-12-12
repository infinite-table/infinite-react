import { MarkdownFileInfo } from './utils/MarkdownFileInfo';
import { withReleasesIndex } from './utils/docsReleases';

import contentJSON from './.gen/index.json';

/**
 * The releases that have a page (content/docs/releases/<version>.page.md),
 * and the content index with their summaries on the releases index.
 */
export const siteReleases = withReleasesIndex(
  contentJSON as {
    paths: Record<string, MarkdownFileInfo>;
    routes: MarkdownFileInfo[];
  },
);

export const siteContent = siteReleases.content;

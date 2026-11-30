'use client';

import Link from 'next/link';
import * as React from 'react';

import { useDocsFrameworkBenchmark } from '@www/components/DocsFrameworks';

/**
 * A link to the benchmark of the visitor's framework (the page's, else the
 * one they chose, else React's): for pages of no framework, like /compare.
 * The static HTML links to the React benchmark; the href changes on
 * hydration.
 */
export function BenchmarkLink(
  props: Omit<React.ComponentProps<typeof Link>, 'href'>,
) {
  return <Link {...props} href={useDocsFrameworkBenchmark()} />;
}

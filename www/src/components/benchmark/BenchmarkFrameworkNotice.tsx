'use client';

import { useFrameworkPreference } from '@thedatagrid/docs-kit/frameworks/react';
import Link from 'next/link';
import * as React from 'react';

import {
  docsFrameworks,
  DOCS_FRAMEWORK_BENCHMARK,
  type DocsFrameworkId,
} from '@www/utils/docsFrameworks';

/**
 * On a benchmark page, when the visitor chose another framework (the header
 * switcher, or a docs page of it): a link to that framework's benchmark.
 * Nothing before hydration, or when there is no choice yet.
 */
export function BenchmarkFrameworkNotice(props: {
  framework: DocsFrameworkId;
}) {
  const [preference] = useFrameworkPreference(docsFrameworks);
  if (!preference || preference === props.framework) {
    return null;
  }
  const label = docsFrameworks.label(preference);
  return (
    <p
      className="benchmark-framework-notice"
      style={{
        margin: '0 0 1.25rem',
        padding: '0.6rem 0.9rem',
        border: '1px solid var(--line-strong)',
        borderRadius: 3,
        background: 'var(--surface)',
        color: 'var(--fg)',
        fontSize: '0.9rem',
      }}
    >
      This is the {docsFrameworks.label(props.framework)} benchmark.{' '}
      <Link
        href={DOCS_FRAMEWORK_BENCHMARK[preference]}
        data-framework-explicit=""
      >
        See the {label} benchmark
      </Link>
      , with the {label} grids.
    </p>
  );
}

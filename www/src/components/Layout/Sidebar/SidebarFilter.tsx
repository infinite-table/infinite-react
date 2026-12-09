'use client';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import type { RouteItem } from '../useRouteMeta';
import { firstMatchPath } from './filterRouteTree';

/**
 * What is typed in the filter of the sidebar. Page.tsx holds it, because the
 * input (in Nav, under the tabs) and the tree (in Sidebar) are siblings.
 */
export const SidebarFilterContext = React.createContext<{
  query: string;
  setQuery: (query: string) => void;
}>({ query: '', setQuery: () => {} });

/**
 * The filter of the sidebar: it keeps the pages whose title has the words
 * typed. Enter opens the first one, Escape clears it.
 */
export function SidebarFilter(props: {
  /** the routes the sidebar shows, to open the first match on Enter */
  routes: RouteItem[];
  query: string;
  onChange: (query: string) => void;
  className?: string;
}) {
  const { routes, query, onChange, className } = props;
  const router = useRouter();
  const inputRef = React.useRef<HTMLInputElement>(null);

  return (
    <div className={`docs-side-filter ${className ?? ''}`}>
      <svg
        className="docs-side-filter__icon"
        viewBox="0 0 16 16"
        width="13"
        height="13"
        aria-hidden
      >
        <circle cx="7" cy="7" r="4.5" />
        <path d="M10.5 10.5L14 14" />
      </svg>
      <input
        ref={inputRef}
        type="text"
        inputMode="search"
        enterKeyHint="go"
        autoComplete="off"
        autoCorrect="off"
        spellCheck={false}
        placeholder="Filter pages"
        aria-label="Filter the pages in the sidebar"
        value={query}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Escape' && query) {
            event.preventDefault();
            onChange('');
          }
          if (event.key === 'Enter') {
            const path = firstMatchPath(routes, query);
            if (path) {
              router.push(path);
            }
          }
        }}
      />
      {query ? (
        <button
          type="button"
          className="docs-side-filter__clear"
          aria-label="Clear the filter"
          // Escape clears it from the keyboard, so Tab goes straight from
          // the input to the pages found
          tabIndex={-1}
          onClick={() => {
            onChange('');
            inputRef.current?.focus();
          }}
        >
          <svg viewBox="0 0 16 16" width="11" height="11" aria-hidden>
            <path d="M3.5 3.5l9 9M12.5 3.5l-9 9" />
          </svg>
        </button>
      ) : null}
    </div>
  );
}

/** Shown in place of the tree when no page matches. */
export function SidebarFilterEmpty(props: { query: string }) {
  return (
    <p className="docs-side-filter-empty" role="status">
      No page title has “{props.query.trim()}”. The search at the top of the
      page looks inside the pages.
    </p>
  );
}

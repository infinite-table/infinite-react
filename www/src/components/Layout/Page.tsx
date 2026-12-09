'use client';

import { newvars } from '@www/styles/www-utils';
import * as React from 'react';

import { Nav } from './Nav';
import { Sidebar } from './Sidebar';
import { SidebarFilterContext } from './Sidebar/SidebarFilter';
import { RouteItem, SidebarContext } from './useRouteMeta';
interface PageProps {
  children: React.ReactNode;
  routeTree: RouteItem[];
  blog?: boolean;
}

export type { RouteItem };

export function Page({ routeTree, children, blog }: PageProps) {
  // const { isOpen, toggleOpen } = React.useContext(MenuContext);
  const [query, setQuery] = React.useState('');
  const filter = React.useMemo(() => ({ query, setQuery }), [query]);
  return (
    <>
      <SidebarContext.Provider value={routeTree}>
        <SidebarFilterContext.Provider value={filter}>
        <div className={`h-auto  flex flex-row`} data-pagefind-body>
          {' '}
          {/*lg:min-h-screen*/}
          <div
            style={{ zIndex: 2000 }}
            className="docs-side-pane no-bg-scrollbar h-auto lg:h-full lg:overflow-y-scroll fixed flex flex-row lg:flex-col py-0 top-0 left-0 right-0 lg:max-w-xs w-full"
          >
            {blog ? (
              <div style={{ marginTop: newvars.header.lineHeight }} />
            ) : (
              <Nav />
            )}
            <Sidebar />
          </div>
          <div className="flex flex-1 w-full h-full self-stretch">
            <div className="w-full min-w-0">
              <main
                className="flex flex-1 self-stretch flex-col items-end text-content-color"
                style={{
                  justifyContent: 'space-around',
                }}
              >
                {children}
              </main>
            </div>
          </div>
        </div>
        </SidebarFilterContext.Provider>
      </SidebarContext.Provider>
    </>
  );
}

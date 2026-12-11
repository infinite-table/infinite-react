'use client';

import { MainNavBar } from '@www/components/Header';

import componentsStyle from '@www/components/components.module.css';

import { Footer } from '@www/components/Footer';
import { MenuProvider } from '@www/components/useMenu';
import { ThemeSync } from '@www/components/ThemeToggle';
import { AuthProvider } from '@www/components/auth/AuthProvider';

export default function ClientLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <AuthProvider>
      <MenuProvider>
        <ThemeSync />
        <div
          className={`w-full flex flex-col ${componentsStyle.minHeightFull}`}
        >
          <MainNavBar />
          {/* each page sets its own width; the header and footer span the window */}
          <div className="w-full flex flex-col flex-1">
            <PageSlot>{children}</PageSlot>
          </div>
          <Footer />
        </div>
      </MenuProvider>
    </AuthProvider>
  );
}

/**
 * The page, under a component rather than straight under the div above.
 * While the page's code is still loading, hydration waits on it and then
 * retries. React 19.2 retries an element by matching it to the next node of
 * the page's HTML again, so the div took the page's first element and the
 * page failed to hydrate (error #418), now and then. A component is retried
 * without matching anything. React 19.3 fixes it (facebook/react#35494).
 */
function PageSlot({ children }: { children: React.ReactNode }) {
  return children;
}

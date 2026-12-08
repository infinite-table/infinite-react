'use client';

/*
 * The visitor's account, for code that must also work without accounts:
 * `useAccount()` is null when the site is built without Clerk, so callers
 * never touch Clerk's hooks outside its provider.
 */

import { useAuth, useClerk } from '@clerk/react';
import * as React from 'react';

export type Account = {
  /** false until Clerk knows whether the visitor is signed in */
  isLoaded: boolean;
  isSignedIn: boolean;
  userId: string | null;
  /** the session token for the site's API (null when signed out) */
  getToken: () => Promise<string | null>;
  /** Clerk's sign-in modal */
  openSignIn: () => void;
};

const AccountContext = React.createContext<Account | null>(null);

export function useAccount() {
  return React.useContext(AccountContext);
}

/** rendered inside <ClerkProvider> (AuthProvider.tsx) */
export function ClerkAccountProvider(props: { children: React.ReactNode }) {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const clerk = useClerk();
  const value = React.useMemo<Account>(
    () => ({
      isLoaded,
      isSignedIn: !!isSignedIn,
      userId: userId ?? null,
      getToken: () => getToken(),
      openSignIn: () => clerk.openSignIn(),
    }),
    [isLoaded, isSignedIn, userId, getToken, clerk],
  );
  return (
    <AccountContext.Provider value={value}>
      {props.children}
    </AccountContext.Provider>
  );
}

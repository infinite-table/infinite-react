'use client';

/*
 * Accounts on infinite-table.com: Clerk, in the browser only.
 *
 * The site is a static export, so there is no server-side `auth()` and no
 * middleware. What an account unlocks (saved Studio configurations, the AI
 * credit) is checked by the API, which verifies the Clerk session token
 * (`account.getToken()`).
 *
 * Clerk is loaded only when it is needed (ClerkRuntime.tsx, a chunk of its
 * own): with the page for a visitor who is signed in or in the middle of
 * signing in, otherwise when the visitor clicks "Sign in". Everyone else is
 * known to be signed out without downloading it.
 *
 * A build without NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY renders the site without
 * accounts: no provider, no account button.
 */

import * as React from 'react';

import {
  type Account,
  AccountContext,
  type AccountControl,
  AccountControlContext,
  clearSignInStarted,
  hasSignedInHint,
  markSignInStarted,
  onSignedInElsewhere,
  shouldLoadWithPage,
} from './account';

const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

export const ACCOUNTS_ENABLED = !!PUBLISHABLE_KEY;

type Runtime = typeof import('./ClerkRuntime');

let runtime: Promise<Runtime> | null = null;
/** the sign-in code, downloaded once */
function loadRuntime() {
  runtime ??= import('./ClerkRuntime');
  // a failed download can be tried again
  runtime.catch(() => {
    runtime = null;
  });
  return runtime;
}

const noToken = () => Promise.resolve(null);

/**
 * How long Clerk gets to say who the visitor is. After that the visitor is
 * taken as signed out and "Sign in" is a button again: a blocked or failed
 * download must not leave the header without it.
 */
const LOAD_TIMEOUT_MS = 15_000;

function LazyAuthProvider(props: {
  publishableKey: string;
  children: React.ReactNode;
}) {
  // whether Clerk runs: decided after a look at the browser
  const [started, setStarted] = React.useState<boolean | null>(null);
  const [Runtime, setRuntime] = React.useState<Runtime | null>(null);
  // what Clerk reports
  const [reported, setReported] = React.useState<Account | null>(null);
  const [signInRequested, setSignInRequested] = React.useState(false);
  const [signedInHint, setSignedInHint] = React.useState(false);
  const [failed, setFailed] = React.useState(false);
  const [userMenuSlot, setUserMenuSlot] = React.useState<HTMLElement | null>(
    null,
  );

  React.useEffect(() => {
    setSignedInHint(hasSignedInHint());
    setStarted(shouldLoadWithPage());
    return onSignedInElsewhere(() => setStarted(true));
  }, []);

  /** Clerk didn't load: back to "Sign in", which tries again */
  const giveUp = React.useCallback(() => {
    clearSignInStarted();
    setStarted(false);
    setReported(null);
    setSignInRequested(false);
    setFailed(true);
  }, []);

  React.useEffect(() => {
    if (!started) return;
    let cancelled = false;
    loadRuntime().then(
      (module) => !cancelled && setRuntime(module),
      () => !cancelled && giveUp(),
    );
    return () => {
      cancelled = true;
    };
  }, [started, giveUp]);

  const loaded = !!reported?.isLoaded;
  React.useEffect(() => {
    if (!started || loaded) return;
    const timer = window.setTimeout(giveUp, LOAD_TIMEOUT_MS);
    return () => window.clearTimeout(timer);
  }, [started, loaded, giveUp]);

  const openSignIn = React.useCallback(() => {
    setFailed(false);
    markSignInStarted();
    setSignInRequested(true);
    setStarted(true);
  }, []);
  const onSignInHandled = React.useCallback(
    () => setSignInRequested(false),
    [],
  );

  const account = React.useMemo<Account>(() => {
    if (started && reported) return reported;
    return {
      // without a sign of an account, the visitor is signed out
      isLoaded: started === false,
      isSignedIn: false,
      userId: null,
      getToken: noToken,
      openSignIn,
    };
  }, [started, reported, openSignIn]);

  const control = React.useMemo<AccountControl>(
    () => ({
      phase:
        started == null
          ? 'unknown'
          : !started
          ? 'idle'
          : reported?.isLoaded
          ? 'ready'
          : 'loading',
      signInRequested,
      failed,
      signedInHint,
      preload: () => void loadRuntime().catch(() => {}),
      setUserMenuSlot,
    }),
    [started, reported, signInRequested, failed, signedInHint],
  );

  return (
    <AccountContext.Provider value={account}>
      <AccountControlContext.Provider value={control}>
        {props.children}
        {started && Runtime ? (
          <Runtime.ClerkRuntime
            publishableKey={props.publishableKey}
            onAccount={setReported}
            signInRequested={signInRequested}
            onSignInHandled={onSignInHandled}
            userMenuSlot={userMenuSlot}
          />
        ) : null}
      </AccountControlContext.Provider>
    </AccountContext.Provider>
  );
}

export function AuthProvider(props: { children: React.ReactNode }) {
  if (!PUBLISHABLE_KEY) return <>{props.children}</>;
  return (
    <LazyAuthProvider publishableKey={PUBLISHABLE_KEY}>
      {props.children}
    </LazyAuthProvider>
  );
}

'use client';

/*
 * The visitor's account, for code that must also work without accounts:
 * `useAccount()` is null when the site is built without Clerk.
 *
 * Nothing here imports Clerk. Clerk is loaded when it is needed (see
 * AuthProvider.tsx), and reports the account through this context.
 */

import * as React from 'react';

export type Account = {
  /**
   * false until it is known whether the visitor is signed in. A visitor with
   * no sign of an account is known to be signed out without loading Clerk.
   */
  isLoaded: boolean;
  isSignedIn: boolean;
  userId: string | null;
  /** the session token for the site's API (null when signed out) */
  getToken: () => Promise<string | null>;
  /** Clerk's sign-in modal; loads Clerk first when it isn't loaded yet */
  openSignIn: () => void;
};

export const AccountContext = React.createContext<Account | null>(null);

export function useAccount() {
  return React.useContext(AccountContext);
}

/**
 * What the header's account control needs beyond the account: where Clerk
 * is in its loading, and the element Clerk's user menu renders into.
 */
export type AccountControl = {
  /**
   * - `unknown`: before the first look at the browser (also on the server);
   * - `idle`: no sign of an account, Clerk is not loaded;
   * - `loading`: Clerk is on its way;
   * - `ready`: Clerk says who the visitor is.
   */
  phase: 'unknown' | 'idle' | 'loading' | 'ready';
  /** the visitor asked to sign in, and Clerk is loading for it */
  signInRequested: boolean;
  /** Clerk didn't load in time (a blocked or failed download) */
  failed: boolean;
  /** the browser has signs of a signed-in visitor, before Clerk confirms it */
  signedInHint: boolean;
  /** downloads the sign-in code without starting it (on hover) */
  preload: () => void;
  /** the element the user menu goes into, once signed in */
  setUserMenuSlot: (element: HTMLElement | null) => void;
};

export const AccountControlContext = React.createContext<AccountControl | null>(
  null,
);

export function useAccountControl() {
  return React.useContext(AccountControlContext);
}

/* ---- whether this browser has an account ---------------------------------- */

const STORAGE_KEY = 'infinite-table:account';
/** how long a click on "Sign in" keeps Clerk loading on the next pages */
const PENDING_MS = 60 * 60 * 1000;

/**
 * `__client_uat` (with a suffix on development instances) is the time of the
 * last sign-in, or 0 when signed out. Clerk sets it on the site's domain, so
 * it can be read before Clerk loads.
 */
function hasSessionCookie() {
  return /(?:^|;\s*)__client_uat(?:_[^=]*)?=[1-9]/.test(document.cookie);
}

function readMark(): string | null {
  try {
    return window.localStorage.getItem(STORAGE_KEY);
  } catch {
    return null;
  }
}

function writeMark(value: string | null) {
  try {
    if (value == null) window.localStorage.removeItem(STORAGE_KEY);
    else window.localStorage.setItem(STORAGE_KEY, value);
  } catch {
    // storage blocked: the cookie is the only sign then
  }
}

/** the visitor signed in on this browser */
export function markSignedIn() {
  if (readMark() !== 'signed-in') writeMark('signed-in');
}

/** the visitor signed out */
export function markSignedOut() {
  writeMark(null);
}

/**
 * The visitor started to sign in. Signing in with Google or GitHub leaves
 * the site and comes back: Clerk has to load on that page to finish.
 */
export function markSignInStarted() {
  if (readMark() !== 'signed-in') writeMark(`pending:${Date.now()}`);
}

/** signing in didn't get anywhere: the next pages don't load Clerk for it */
export function clearSignInStarted() {
  if (readMark()?.startsWith('pending:')) writeMark(null);
}

/** the browser has signs of a signed-in visitor */
export function hasSignedInHint() {
  return hasSessionCookie() || readMark() === 'signed-in';
}

/**
 * Whether Clerk should load with the page: the visitor is (probably) signed
 * in, is in the middle of signing in, or arrives on one of Clerk's links.
 */
export function shouldLoadWithPage() {
  if (hasSignedInHint()) return true;
  const mark = readMark();
  if (mark?.startsWith('pending:')) {
    const started = Number(mark.slice('pending:'.length));
    if (Date.now() - started < PENDING_MS) return true;
    writeMark(null);
  }
  const { search, hash } = window.location;
  return /__clerk|sso-callback/.test(`${search}${hash}`);
}

/** calls back when another tab signs in */
export function onSignedInElsewhere(callback: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === STORAGE_KEY && event.newValue === 'signed-in') callback();
  };
  window.addEventListener('storage', onStorage);
  return () => window.removeEventListener('storage', onStorage);
}

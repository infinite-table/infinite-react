'use client';

/*
 * The header's account control: "Sign in" (Clerk's modal, which also signs
 * up) for visitors, the user menu once signed in.
 *
 * Until Clerk loads, an invisible stand-in of the same size keeps the place,
 * so the header doesn't shift: the button for visitors, the avatar when
 * Clerk's cookie says the visitor is signed in.
 */

import { SignInButton, UserButton, useAuth } from '@clerk/react';
import * as React from 'react';

import { ACCOUNTS_ENABLED } from './AuthProvider';

/**
 * `__client_uat` (with a suffix on development instances) is the time of the
 * last sign-in, or 0 when signed out. Clerk sets it on the site's domain, so
 * it can be read before Clerk loads.
 */
function readSignedInHint() {
  return /(?:^|;\s*)__client_uat(?:_[^=]*)?=[1-9]/.test(document.cookie);
}
const subscribe = () => () => {};
const serverHint = () => false;

function SignInLabel() {
  return (
    <>
      <span className="site-signin__text">Sign in</span>
      <svg
        className="site-signin__icon"
        viewBox="0 0 16 16"
        width="16"
        height="16"
        aria-hidden="true"
      >
        <circle
          cx="8"
          cy="5.5"
          r="2.75"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
        />
        <path
          d="M2.75 14c.6-2.7 2.7-4.25 5.25-4.25S12.65 11.3 13.25 14"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.4"
          strokeLinecap="round"
        />
      </svg>
    </>
  );
}

function ClerkAccountButton() {
  const { isLoaded, isSignedIn } = useAuth();
  const signedInHint = React.useSyncExternalStore(
    subscribe,
    readSignedInHint,
    serverHint,
  );

  if (!isLoaded) {
    return (
      <span className="site-account site-account--loading" aria-hidden="true">
        {signedInHint ? (
          <span className="site-account__avatar" />
        ) : (
          <span className="site-signin">
            <SignInLabel />
          </span>
        )}
      </span>
    );
  }
  if (isSignedIn) {
    return (
      <span className="site-account">
        <UserButton />
      </span>
    );
  }
  return (
    <span className="site-account">
      <SignInButton mode="modal">
        <button type="button" className="site-signin" aria-label="Sign in">
          <SignInLabel />
        </button>
      </SignInButton>
    </span>
  );
}

export function AccountButton() {
  return ACCOUNTS_ENABLED ? <ClerkAccountButton /> : null;
}

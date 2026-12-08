'use client';

/*
 * The header's account control: "Sign in" (Clerk's modal, which also signs
 * up) for visitors, the user menu once signed in.
 *
 * Clerk isn't loaded for a visitor with no sign of an account
 * (AuthProvider.tsx): "Sign in" is a plain button, and the click loads Clerk
 * and then opens its modal. When Clerk loads with the page, an invisible
 * stand-in of the same size keeps the place until it knows who the visitor
 * is, so the header doesn't shift: the avatar when the browser has signs of
 * a signed-in visitor, the button otherwise.
 */

import * as React from 'react';

import { useAccount, useAccountControl } from './account';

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

export function AccountButton() {
  const account = useAccount();
  const control = useAccountControl();
  // a build without accounts
  if (!account || !control) return null;

  if (account.isSignedIn) {
    // Clerk's user menu renders into this element (ClerkRuntime.tsx)
    return <span className="site-account" ref={control.setUserMenuSlot} />;
  }

  const waiting =
    control.phase === 'unknown' ||
    (control.phase === 'loading' && !control.signInRequested);
  if (waiting) {
    return (
      <span className="site-account site-account--loading" aria-hidden="true">
        {control.signedInHint ? (
          <span className="site-account__avatar" />
        ) : (
          <span className="site-signin">
            <SignInLabel />
          </span>
        )}
      </span>
    );
  }

  // the visitor clicked, and Clerk is on its way
  const busy = control.phase === 'loading';
  return (
    <span className="site-account">
      <button
        type="button"
        className="site-signin"
        aria-label="Sign in"
        aria-busy={busy || undefined}
        title={
          control.failed
            ? "Sign-in didn't load. Check your connection or content blocker, then try again."
            : undefined
        }
        data-failed={control.failed || undefined}
        onPointerEnter={control.preload}
        onFocus={control.preload}
        onClick={busy ? undefined : account.openSignIn}
      >
        <SignInLabel />
      </button>
    </span>
  );
}

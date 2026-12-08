'use client';

/*
 * Clerk itself: the only module of the site that imports it. AuthProvider
 * loads this file when Clerk is needed, so pages read by visitors without an
 * account never download it.
 *
 * Clerk doesn't wrap the site. It runs next to it, reports the account
 * (`onAccount`) and renders the user menu into the header's slot.
 */

import { ClerkProvider, UserButton, useAuth, useClerk } from '@clerk/react';
import { useRouter } from 'next/navigation';
import * as React from 'react';
import { createPortal } from 'react-dom';

import { type Account, markSignedIn, markSignedOut } from './account';

/** Clerk's appearance variable → the site token it takes (styles/tokens.css) */
const TOKENS = {
  colorPrimary: '--accent',
  colorPrimaryForeground: '--accent-fg',
  colorBackground: '--bg',
  colorForeground: '--fg',
  colorMuted: '--surface',
  colorMutedForeground: '--muted',
  colorInput: '--bg',
  colorInputForeground: '--fg',
  colorBorder: '--line-strong',
  colorNeutral: '--fg',
} as const;

type Variables = Partial<Record<keyof typeof TOKENS, string>>;

function readVariables(): Variables {
  const html = document.documentElement;
  const style = getComputedStyle(html);
  const tokens: Record<keyof typeof TOKENS, string> = { ...TOKENS };
  // Clerk draws borders lighter than the color it is given: on dark
  // backgrounds --line-strong all but disappears
  if (html.getAttribute('data-theme') === 'dark')
    tokens.colorBorder = '--muted';
  const variables: Variables = {};
  for (const [name, token] of Object.entries(tokens)) {
    const value = style.getPropertyValue(token).trim();
    if (value) variables[name as keyof typeof TOKENS] = value;
  }
  return variables;
}

/**
 * The sign-in modal and the user menu in the site's colors. Clerk derives
 * shades from the colors it is given, so they have to be real colors, not
 * `var(--accent)`: they are read from the page, again when the site switches
 * between light and dark (`<html data-theme>`).
 */
function useSiteAppearance() {
  const [variables, setVariables] = React.useState<Variables | null>(null);
  React.useEffect(() => {
    const update = () => setVariables(readVariables());
    update();
    const observer = new MutationObserver(update);
    observer.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-theme'],
    });
    return () => observer.disconnect();
  }, []);
  return React.useMemo(
    () =>
      variables
        ? {
            variables: {
              ...variables,
              fontFamily: 'inherit',
              borderRadius: '4px',
            },
          }
        : undefined,
    [variables],
  );
}

type BridgeProps = {
  /** the account, each time Clerk's view of it changes */
  onAccount: (account: Account) => void;
  /** the visitor clicked "Sign in" before Clerk was loaded */
  signInRequested: boolean;
  /** the request was served: the modal is open, or the visitor is signed in */
  onSignInHandled: () => void;
  /** where the user menu renders (the header) */
  userMenuSlot: HTMLElement | null;
};

function Bridge(props: BridgeProps) {
  const { isLoaded, isSignedIn, userId, getToken } = useAuth();
  const clerk = useClerk();
  const { onAccount, onSignInHandled, signInRequested } = props;

  React.useEffect(() => {
    onAccount({
      isLoaded,
      isSignedIn: !!isSignedIn,
      userId: userId ?? null,
      getToken: () => getToken(),
      openSignIn: () => clerk.openSignIn(),
    });
  }, [isLoaded, isSignedIn, userId, getToken, clerk, onAccount]);

  // the next pages load Clerk with the page while the visitor is signed in
  const wasSignedIn = React.useRef(false);
  React.useEffect(() => {
    if (!isLoaded) return;
    if (isSignedIn) markSignedIn();
    else if (wasSignedIn.current) markSignedOut();
    wasSignedIn.current = !!isSignedIn;
  }, [isLoaded, isSignedIn]);

  React.useEffect(() => {
    if (!isLoaded || !signInRequested) return;
    if (!isSignedIn) clerk.openSignIn();
    onSignInHandled();
  }, [isLoaded, isSignedIn, signInRequested, clerk, onSignInHandled]);

  return isLoaded && isSignedIn && props.userMenuSlot
    ? createPortal(<UserButton />, props.userMenuSlot)
    : null;
}

export function ClerkRuntime(props: BridgeProps & { publishableKey: string }) {
  const { publishableKey, ...bridge } = props;
  const router = useRouter();
  const appearance = useSiteAppearance();
  return (
    <ClerkProvider
      publishableKey={publishableKey}
      routerPush={(to) => router.push(to)}
      routerReplace={(to) => router.replace(to)}
      appearance={appearance}
    >
      <Bridge {...bridge} />
    </ClerkProvider>
  );
}

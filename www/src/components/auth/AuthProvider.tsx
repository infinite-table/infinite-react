'use client';

/*
 * Accounts on infinite-table.com: Clerk, in the browser only.
 *
 * The site is a static export, so there is no server-side `auth()` and no
 * middleware. What an account unlocks (saved Studio configurations, the AI
 * credit) is checked by the API, which verifies the Clerk session token
 * (`useAuth().getToken()`).
 *
 * A build without NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY renders the site without
 * accounts: no provider, no account button.
 */

import { ClerkProvider } from '@clerk/react';
import { useRouter } from 'next/navigation';
import * as React from 'react';

import { ClerkAccountProvider } from './account';

const PUBLISHABLE_KEY = process.env.NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY;

export const ACCOUNTS_ENABLED = !!PUBLISHABLE_KEY;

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

function SiteClerkProvider(props: {
  publishableKey: string;
  children: React.ReactNode;
}) {
  const router = useRouter();
  const appearance = useSiteAppearance();
  return (
    <ClerkProvider
      publishableKey={props.publishableKey}
      routerPush={(to) => router.push(to)}
      routerReplace={(to) => router.replace(to)}
      appearance={appearance}
    >
      <ClerkAccountProvider>{props.children}</ClerkAccountProvider>
    </ClerkProvider>
  );
}

export function AuthProvider(props: { children: React.ReactNode }) {
  if (!PUBLISHABLE_KEY) return <>{props.children}</>;
  return (
    <SiteClerkProvider publishableKey={PUBLISHABLE_KEY}>
      {props.children}
    </SiteClerkProvider>
  );
}

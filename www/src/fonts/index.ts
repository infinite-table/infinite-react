/*
 * The site's fonts, served from this folder: the build makes no request to
 * Google Fonts. IBM Plex Sans and JetBrains Mono are variable fonts, one file
 * per subset, as Google Fonts splits them (these are the files next/font/google
 * used to download).
 *
 * The latin files are loaded here, so that next/font preloads them. The other
 * subsets, the fallback fonts and the two variables the site reads
 * (--font-plex-sans, --font-jetbrains-mono) are in fonts.css: next/font/local
 * drops `unicode-range` with Turbopack, and without it a character the latin
 * file doesn't have would download every other subset.
 *
 * The .ttf files in og/ are for the Open Graph images (app/og), whose renderer
 * can't read woff2. The licenses (OFL) are next to the files.
 */
import localFont from 'next/font/local';

import './fonts.css';

const plexSansLatin = localFont({
  src: './ibm-plex-sans/ibm-plex-sans-latin.woff2',
  weight: '400 700',
  display: 'swap',
  variable: '--font-plex-sans-latin',
  // the fallback font is in fonts.css: it has to come after the other subsets
  adjustFontFallback: false,
});

const jetbrainsMonoLatin = localFont({
  src: './jetbrains-mono/jetbrains-mono-latin.woff2',
  weight: '400 600',
  display: 'swap',
  variable: '--font-jetbrains-mono-latin',
  adjustFontFallback: false,
});

/** The classes that set the variables of the latin families, for `<html>`. */
export const fontVariables = `${plexSansLatin.variable} ${jetbrainsMonoLatin.variable}`;

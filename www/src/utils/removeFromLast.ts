/**
 * Remove one string from another, from the end.
 * @param path A string
 * @param key Another string cursor
 */
export function removeFromLast(path: string, key: string) {
  const i = path.lastIndexOf(key);
  return i === -1 ? path : path.substring(0, i);
}

/**
 * The address of a page whose path may end in its file's extension
 * (`/docs/x.md`): without it. A dot elsewhere stays, as in a release's
 * address (`/docs/releases/12.1.1`).
 */
export function withoutPageExtension(path: string) {
  return path.replace(/\.(html|mdx?)$/, '');
}

// With nodejs_compat, process.env holds the Worker's settings and secrets.
declare const process: { env: Record<string, string | undefined> };

// The private license package has no types.
declare module '@adaptabletools/infinite-license/bin/infinite-init' {
  export function getInfiniteTableLicense(args: string[]): Promise<string>;
}

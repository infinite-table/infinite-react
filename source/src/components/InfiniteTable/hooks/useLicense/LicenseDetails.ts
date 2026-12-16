export type LicenseDetails = {
  start: Date;
  end: Date;
  owner: string;
  distribution: boolean;
  trial: boolean;
  skipAirtable?: boolean;
  type: string;
  count?: number;
  timestamp?: number;

  ref: string;
  /** OEM licenses: optional ancestor CSS selector verified post-mount. */
  hostSelector?: string;
  /** OEM licenses: optional maximum major version lock (e.g. 12). */
  major?: number;
};

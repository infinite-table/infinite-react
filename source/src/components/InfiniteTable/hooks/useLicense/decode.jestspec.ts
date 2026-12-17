import { generateKeyPairSync, type KeyObject, sign } from 'node:crypto';

import { crc32_compute_string } from './crc32';
import {
  checkLicense,
  checkLicenseDetailed,
  decode,
  FREE_USAGE_MESSAGE,
  V1_MAX_END_DATE,
} from './decode';
import { verifyEd25519 } from './ed25519';
import { matchesLicenseHostSelector } from './getLicenseStatus';

// a genuine v1 license key, which expired on 2026-11-04 - its Ref field is
// base64, so it contains `=` (padding)
const EXPIRED_LICENSE_KEY =
  'AppName=ExpiredTest-Universal|Owner=ExpiredTest|StartDate=2026-01-01|EndDate=2026-11-04|Ref=AdaptableLicense-InfiniteTable:T3duZXI9RXhwaXJlZFRlc3R8U3RhcnREYXRlPTIwMjYtMDEtMDF8RW5kRGF0ZT0yMDI2LTExLTA0fERldkNvdW50PTF8VHlwZT11bml2ZXJzYWx8UmVmPUFkYXB0YWJsZUluZmluaXRlfFRTPTE3OTQ5MjQ5NzYyNDl8Qz0zMDU1Njc2NDAzLDMwOTkwMzUxOTksMzE5MzQ4ODQ4MiwyNzYzNTg1MjQ5LDIyMTIyOTQ1ODMsMjA3OTU4MzEwLDEwOTc4NTM5NzcsNzYxNjgwMA==|TS=1794924973187|C=3060863176,3324160607,2998443810,207958310,1097853977,7616800,2092722889';

const noop = () => {};

function makeTestKeyPair() {
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  const pubDer = publicKey.export({ format: 'der', type: 'spki' });
  const rawPub = pubDer.subarray(pubDer.length - 32).toString('base64url');
  return { privateKey, publicKeyBase64Url: rawPub };
}

function signV2Key(
  fields: Array<[string, string]>,
  privateKey: KeyObject,
): string {
  const body = fields
    .map(([k, v]) => `${k}=${encodeURIComponent(v)}`)
    .join('|');
  const sig = sign(null, new TextEncoder().encode(body), privateKey).toString(
    'base64url',
  );
  return `${body}|S=${sig}`;
}

function makeV1Key(endDate: string, owner = 'LegacyCustomer'): string {
  const fields = [
    { name: 'Owner', value: owner },
    { name: 'StartDate', value: '2026-01-01' },
    { name: 'EndDate', value: endDate },
    { name: 'DevCount', value: '3' },
    { name: 'Type', value: 'universal' },
    { name: 'TS', value: '1767225600000' },
  ];
  const body = fields.map((f) => `${f.name}=${f.value}`).join('|');
  const crcs = fields.map((f) => crc32_compute_string(f.value));
  crcs.push(crc32_compute_string(body));
  return `${body}|C=${crcs.reverse().join(',')}`;
}

function hexToBytes(hex: string): Uint8Array {
  const out = new Uint8Array(hex.length / 2);
  for (let i = 0; i < out.length; i++) {
    out[i] = parseInt(hex.slice(i * 2, i * 2 + 2), 16);
  }
  return out;
}

describe('license decode', () => {
  describe('Ed25519 verification', () => {
    it('verifies RFC 8032 test vector', () => {
      const pub = hexToBytes(
        'd75a980182b10ab7d54bfed3c964073a0ee172f3daa62325af021a68f707511a',
      );
      const sig = hexToBytes(
        'e5564300c360ac729086e2cc806e828a84877f1eb8e5d974d873e06522490155' +
          '5fb8821590a33bacc61e39701cf9b46bd25bf5f0595bbe24655141438e7a100b',
      );
      expect(verifyEd25519(sig, new Uint8Array(0), pub)).toBe(true);
      expect(verifyEd25519(sig, new Uint8Array([1]), pub)).toBe(false);
    });
  });

  describe('legacy v1 keys and their cutoff', () => {
    it('decodes a key whose field values contain "="', () => {
      const details = decode(EXPIRED_LICENSE_KEY);

      expect(details.owner).toBe('ExpiredTest');
      expect(details.end.toISOString()).toBe('2026-11-04T00:00:00.000Z');
      expect(details.ref.endsWith('==')).toBe(true);
    });

    it('reports a genuine key that ended before the version was published as expired', () => {
      expect(
        checkLicense(
          EXPIRED_LICENSE_KEY,
          { publishedAt: Date.UTC(2026, 10, 17), version: '12.1.0' },
          noop,
        ),
      ).toBe('expired');
    });

    it('reports the same key as valid for a version published before it ended', () => {
      expect(
        checkLicense(
          EXPIRED_LICENSE_KEY,
          { publishedAt: Date.UTC(2026, 5, 1), version: '12.1.0' },
          noop,
        ),
      ).toBe('valid');
    });

    it('accepts a genuine v1 key that ends on the cutoff date', () => {
      const key = makeV1Key(V1_MAX_END_DATE);
      expect(
        checkLicense(
          key,
          { publishedAt: Date.UTC(2027, 3, 15), version: '12.2.0' },
          noop,
        ),
      ).toBe('valid');
    });

    it('accepts a one-year v1 key sold before signed keys replaced them', () => {
      expect(
        checkLicense(
          makeV1Key('2027-12-17'),
          { publishedAt: Date.UTC(2027, 0, 15), version: '12.2.0' },
          noop,
        ),
      ).toBe('valid');
    });

    it('rejects a v1 key that ends after the cutoff date', () => {
      const key = makeV1Key('2028-04-01');
      expect(
        checkLicense(
          key,
          { publishedAt: Date.UTC(2026, 11, 16), version: '12.2.0' },
          noop,
        ),
      ).toBe('invalid');
    });

    it('reports a tampered v1 key as invalid', () => {
      expect(
        checkLicense(
          EXPIRED_LICENSE_KEY.replace(
            'EndDate=2026-11-04',
            'EndDate=2027-04-01',
          ),
          { publishedAt: Date.UTC(2026, 10, 17), version: '12.1.0' },
          noop,
        ),
      ).toBe('invalid');
      expect(
        checkLicense('<INVALID>', { publishedAt: 0, version: '12.1.0' }, noop),
      ).toBe('invalid');
    });
  });

  describe('readable signed V=2 keys (valid, close to expiry, expired in/out of scope, invalid, OEM, "=" and "|")', () => {
    const { privateKey, publicKeyBase64Url } = makeTestKeyPair();

    it('validates readable V=2 keys covering the current version (far future and close to expiry)', () => {
      const farFuture = signV2Key(
        [
          ['V', '2'],
          ['Product', 'infinite'],
          ['Owner', 'Acme Corp'],
          ['Type', 'universal'],
          ['Seats', '5'],
          ['StartDate', '2026-12-16'],
          ['EndDate', '2028-12-16'],
          ['Created', '2026-12-16'],
        ],
        privateKey,
      );
      expect(farFuture).toContain(
        'V=2|Product=infinite|Owner=Acme%20Corp|Type=universal|Seats=5|StartDate=2026-12-16|EndDate=2028-12-16|Created=2026-12-16|S=',
      );
      expect(
        checkLicense(
          farFuture,
          { publishedAt: Date.UTC(2026, 11, 16), version: '12.2.0' },
          noop,
          { publicKey: publicKeyBase64Url },
        ),
      ).toBe('valid');

      // Close to expiry (ends 3 days after version release)
      const closeToExpiry = signV2Key(
        [
          ['V', '2'],
          ['Product', 'infinite'],
          ['Owner', 'Acme Corp'],
          ['Type', 'universal'],
          ['Seats', '5'],
          ['StartDate', '2026-01-01'],
          ['EndDate', '2026-12-19'],
          ['Created', '2026-01-01'],
        ],
        privateKey,
      );
      expect(
        checkLicense(
          closeToExpiry,
          { publishedAt: Date.UTC(2026, 11, 16), version: '12.2.0' },
          noop,
          { publicKey: publicKeyBase64Url },
        ),
      ).toBe('valid');
    });

    it('roundtrips "=" and "|" safely inside owner, ref, and hostSelector', () => {
      const key = signV2Key(
        [
          ['V', '2'],
          ['Product', 'infinite'],
          ['Owner', 'A=B | C=D Ltd'],
          ['Type', 'oem'],
          ['Host', '[data-host="x|y=z"]'],
          ['StartDate', '2026-12-16'],
          ['EndDate', '2035-12-31'],
          ['Created', '2026-12-16'],
          ['Ref', 'id=1|S=fake|pad=='],
        ],
        privateKey,
      );

      const detailed = checkLicenseDetailed(
        key,
        { publishedAt: Date.UTC(2026, 11, 16), version: '12.2.0' },
        noop,
        { publicKey: publicKeyBase64Url },
      );
      expect(detailed.status).toBe('valid');
      expect(detailed.details?.owner).toBe('A=B | C=D Ltd');
      expect(detailed.details?.hostSelector).toBe('[data-host="x|y=z"]');
      expect(detailed.details?.ref).toBe('id=1|S=fake|pad==');
    });

    it('distinguishes expired V=2 keys that give access vs do not give access to the current version', () => {
      const keyEndedOct2026 = signV2Key(
        [
          ['V', '2'],
          ['Product', 'infinite'],
          ['Owner', 'Acme Corp'],
          ['Type', 'universal'],
          ['Seats', '3'],
          ['StartDate', '2025-10-01'],
          ['EndDate', '2026-10-01'],
          ['Created', '2025-10-01'],
        ],
        privateKey,
      );

      // Gives access: version was published BEFORE license ended (perpetual fallback)
      expect(
        checkLicense(
          keyEndedOct2026,
          { publishedAt: Date.UTC(2026, 8, 1), version: '12.0.0' },
          noop,
          { publicKey: publicKeyBase64Url },
        ),
      ).toBe('valid');

      // Does NOT give access: version was published AFTER license ended
      expect(
        checkLicense(
          keyEndedOct2026,
          { publishedAt: Date.UTC(2026, 11, 16), version: '12.2.0' },
          noop,
          { publicKey: publicKeyBase64Url },
        ),
      ).toBe('expired');
    });

    it('rejects tampered V=2 keys, wrong signing keys, and other products', () => {
      const genuine = signV2Key(
        [
          ['V', '2'],
          ['Product', 'infinite'],
          ['Owner', 'Acme Corp'],
          ['Type', 'universal'],
          ['Seats', '1'],
          ['StartDate', '2026-12-16'],
          ['EndDate', '2027-12-16'],
          ['Created', '2026-12-16'],
        ],
        privateKey,
      );

      // Tampered signature
      expect(
        checkLicense(
          `${genuine.slice(0, -4)}AAAA`,
          { publishedAt: Date.UTC(2026, 11, 16), version: '12.2.0' },
          noop,
          { publicKey: publicKeyBase64Url },
        ),
      ).toBe('invalid');

      // Tampered EndDate in readable body
      expect(
        checkLicense(
          genuine.replace('EndDate=2027-12-16', 'EndDate=2099-12-31'),
          { publishedAt: Date.UTC(2026, 11, 16), version: '12.2.0' },
          noop,
          { publicKey: publicKeyBase64Url },
        ),
      ).toBe('invalid');

      // Wrong public key
      const other = makeTestKeyPair();
      expect(
        checkLicense(
          genuine,
          { publishedAt: Date.UTC(2026, 11, 16), version: '12.2.0' },
          noop,
          { publicKey: other.publicKeyBase64Url },
        ),
      ).toBe('invalid');

      // Different product
      const otherProduct = signV2Key(
        [
          ['V', '2'],
          ['Product', 'other'],
          ['Owner', 'Acme'],
          ['Type', 'universal'],
          ['StartDate', '2026-12-16'],
          ['EndDate', '2027-12-16'],
          ['Created', '2026-12-16'],
        ],
        privateKey,
      );
      expect(
        checkLicense(
          otherProduct,
          { publishedAt: Date.UTC(2026, 11, 16), version: '12.2.0' },
          noop,
          { publicKey: publicKeyBase64Url },
        ),
      ).toBe('invalid');
    });

    it('supports signed OEM keys with hostSelector and major version constraints', () => {
      const oemKey = signV2Key(
        [
          ['V', '2'],
          ['Product', 'infinite'],
          ['Owner', 'Host Platform OEM'],
          ['Type', 'oem'],
          ['Host', '[data-host="embedded-grid"]'],
          ['Major', '12'],
          ['StartDate', '2026-12-16'],
          ['EndDate', '2035-12-31'],
          ['Created', '2026-12-16'],
        ],
        privateKey,
      );

      // Valid on version 12.x
      const detailed = checkLicenseDetailed(
        oemKey,
        { publishedAt: Date.UTC(2026, 11, 16), version: '12.2.0' },
        noop,
        { publicKey: publicKeyBase64Url },
      );
      expect(detailed.status).toBe('valid');
      expect(detailed.details?.hostSelector).toBe(
        '[data-host="embedded-grid"]',
      );
      expect(detailed.details?.major).toBe(12);

      // Out of scope on major 13.x
      expect(
        checkLicense(
          oemKey,
          { publishedAt: Date.UTC(2027, 6, 1), version: '13.0.0' },
          noop,
          { publicKey: publicKeyBase64Url },
        ),
      ).toBe('expired');

      // Host selector matching helper
      const matchingEl = {
        closest: (selector: string) =>
          selector === '[data-host="embedded-grid"]' ? ({} as Element) : null,
      } as unknown as Element;
      const nonMatchingEl = {
        closest: () => null,
      } as unknown as Element;

      expect(
        matchesLicenseHostSelector(matchingEl, detailed.details?.hostSelector),
      ).toBe(true);
      expect(
        matchesLicenseHostSelector(
          nonMatchingEl,
          detailed.details?.hostSelector,
        ),
      ).toBe(false);
    });
  });

  describe('console output', () => {
    let info: jest.SpyInstance;
    let warn: jest.SpyInstance;
    let error: jest.SpyInstance;

    beforeEach(() => {
      info = jest.spyOn(console, 'info').mockImplementation(noop);
      warn = jest.spyOn(console, 'warn').mockImplementation(noop);
      error = jest.spyOn(console, 'error').mockImplementation(noop);
    });
    afterEach(() => {
      info.mockRestore();
      warn.mockRestore();
      error.mockRestore();
    });

    it('logs the free usage note as info, once, with no warning or error, when there is no license key', () => {
      // a second grid (or a second render) does not repeat the note
      checkLicense('', { publishedAt: 0, version: 'test' });
      checkLicense('', { publishedAt: 0, version: 'test' });

      expect(error).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
      expect(info.mock.calls).toEqual([[FREE_USAGE_MESSAGE]]);
    });

    it('logs an error, and no free usage note, for a key that is not valid', () => {
      checkLicense('<INVALID>', { publishedAt: 0, version: 'test' });

      expect(info).not.toHaveBeenCalled();
      expect(warn).not.toHaveBeenCalled();
      expect(error.mock.calls.flat().join('\n')).toContain(
        "You don't have a valid Infinite Table license",
      );
    });
  });
});

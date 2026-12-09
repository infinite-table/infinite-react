/*
 * The license goes to the buyer by email: ConvertKit (Kit) adds them to a
 * form with the "client" tag, and its automation sends the email with the
 * fields below.
 */

export type ConvertKitEnv = {
  CONVERTKIT_API_KEY?: string;
  CONVERTKIT_FORM_ID?: string;
  CONVERTKIT_TAG_ID?: string;
  /** for the tests */
  CONVERTKIT_ENDPOINT?: string;
};

export async function sendLicense(
  env: ConvertKitEnv,
  license: { email: string; key: string; count: number; endDate: string },
) {
  const endpoint = env.CONVERTKIT_ENDPOINT || 'https://api.convertkit.com';
  const response = await fetch(
    `${endpoint}/v3/forms/${env.CONVERTKIT_FORM_ID}/subscribe`,
    {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({
        api_key: env.CONVERTKIT_API_KEY,
        email: license.email,
        tags: [env.CONVERTKIT_TAG_ID],
        fields: {
          license_key: license.key,
          license_count: license.count,
          expiry_date: license.endDate,
          purchase_timestamp: new Date().toISOString(),
        },
      }),
    },
  );
  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(
      `ConvertKit answered ${response.status}: ${text.slice(0, 200)}`,
    );
  }
}

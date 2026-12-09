/*
 * Stands in for the `airtable` package, which the license package uses to
 * save every license. The package's browser build fails on Workers, and its
 * Node build needs Node's http. This is the one call the license package
 * makes, with fetch:
 *
 *   new Airtable({ apiKey }).base(baseId)(table).create(records, callback)
 *
 * wrangler.jsonc points `airtable` here (`alias`). AIRTABLE_ENDPOINT is for
 * the tests.
 */

class Airtable {
  constructor({ apiKey } = {}) {
    if (!apiKey) {
      throw new Error('An API key is required to connect to Airtable');
    }
    this.apiKey = apiKey;
  }

  base(baseId) {
    const apiKey = this.apiKey;
    return (table) => ({
      create(records, callback) {
        const endpoint =
          process.env.AIRTABLE_ENDPOINT || 'https://api.airtable.com';
        fetch(`${endpoint}/v0/${baseId}/${encodeURIComponent(table)}`, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${apiKey}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({ records }),
        })
          .then(async (response) => {
            const body = await response.json().catch(() => ({}));
            if (!response.ok) {
              const type = body?.error?.type || body?.error || response.status;
              throw new Error(`Airtable refused the record: ${type}`);
            }
            return body.records;
          })
          .then(
            (created) => callback(null, created),
            (error) => callback(error),
          );
      },
    });
  }
}

module.exports = Airtable;

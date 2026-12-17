/*
 * The email that takes a license key to its buyer: the subject, an HTML
 * version and a plain-text one. The wording lives here; change it and
 * deploy the Worker (npm run deploy).
 */

export type LicenseEmailDetails = {
  /** who the license is for: the company, usually */
  owner: string;
  /** the number of developers */
  count: number;
  key: string;
  /** yyyy-mm-dd */
  endDate: string;
};

const DOCS = 'https://infinite-table.com/docs/learn/licensing';
/** the first version that accepts signed keys (src/license.ts) */
const MIN_VERSION = '12.2.0';
const SUPPORT = 'admin@infinite-table.com';

const escapeHtml = (text: string) =>
  text.replace(
    /[&<>"']/g,
    (c) =>
      ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[
        c
      ]!,
  );

const developers = (count: number) =>
  count === 1 ? '1 developer' : `${count} developers`;

/** 2027-12-09 → 9 December 2027 */
function longDate(date: string) {
  const day = new Date(`${date}T00:00:00Z`);
  return isNaN(day.getTime())
    ? date
    : day.toLocaleDateString('en-GB', {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
        timeZone: 'UTC',
      });
}

export function licenseEmail({ owner, count, key, endDate }: LicenseEmailDetails) {
  const until = longDate(endDate);
  const subject = 'Your Infinite Table license key';

  const text = `Hello,

Thank you for choosing Infinite Table! Here is your license key, for ${owner}, for ${developers(count)}, valid until ${until}:

${key}

How to use it

React and Vue: give it to every grid.
  <InfiniteTable licenseKey="your-license-key" ... />

Angular: once, in your application config.
  provideInfiniteTable({ licenseKey: 'your-license-key' })

One key covers the React, Vue and Angular packages, for your whole team. It works with Infinite Table ${MIN_VERSION} and every later version released until ${until}. Those versions keep working without the license footer after that date, too. If you use an earlier version and can't upgrade, reply to this email and we'll send you a key for it.

More about licensing: ${DOCS}

Questions? Reply to this email, or write to ${SUPPORT}.

The Infinite Table team
https://infinite-table.com
`;

  const code = (content: string) =>
    `<pre style="margin:8px 0 16px;padding:12px 14px;background:#f4f4f6;border-radius:6px;font:13px/1.5 ui-monospace,SFMono-Regular,Menlo,Consolas,monospace;white-space:pre-wrap;word-break:break-all;color:#111">${escapeHtml(content)}</pre>`;

  const html = `<!doctype html>
<html lang="en">
<head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${subject}</title></head>
<body style="margin:0;padding:0;background:#ffffff">
<div style="max-width:600px;margin:0 auto;padding:24px 16px;font:15px/1.6 -apple-system,BlinkMacSystemFont,'Segoe UI',Roboto,Helvetica,Arial,sans-serif;color:#1a1a1a">
<p style="margin:0 0 16px">Hello,</p>
<p style="margin:0 0 16px">Thank you for choosing Infinite Table! Here is your license key, for <strong>${escapeHtml(owner)}</strong>, for ${developers(count)}, valid until <strong>${until}</strong>:</p>
${code(key)}
<h2 style="margin:24px 0 8px;font-size:17px">How to use it</h2>
<p style="margin:0">React and Vue: give it to every grid.</p>
${code('<InfiniteTable licenseKey="your-license-key" ... />')}
<p style="margin:0">Angular: once, in your application config.</p>
${code("provideInfiniteTable({ licenseKey: 'your-license-key' })")}
<p style="margin:0 0 16px">One key covers the React, Vue and Angular packages, for your whole team. It works with Infinite Table ${MIN_VERSION} and every later version released until ${until}. Those versions keep working without the license footer after that date, too. If you use an earlier version and can't upgrade, reply to this email and we'll send you a key for it.</p>
<p style="margin:0 0 16px"><a href="${DOCS}" style="color:#5b4bdb">More about licensing</a></p>
<p style="margin:0 0 16px">Questions? Reply to this email, or write to <a href="mailto:${SUPPORT}" style="color:#5b4bdb">${SUPPORT}</a>.</p>
<p style="margin:0">The Infinite Table team<br><a href="https://infinite-table.com" style="color:#5b4bdb">infinite-table.com</a></p>
</div>
</body>
</html>
`;

  return { subject, text, html };
}

import { test, expect } from '@testing';

import { exportCsv, readDownload } from './exportSpecUtils';

// CRLF between records, none after the last one
const lines = (...records: string[]) => records.join('\r\n');

test.describe('Export: CSV', () => {
  test.use({ locale: 'en-US' });

  test('the downloaded file starts with a UTF-8 BOM; blob.text() gives the text without it', async ({
    page,
  }) => {
    await page.waitForInfinite();

    const { fileName, bytes } = await readDownload(page, () =>
      page.click('[data-name="export"]'),
    );
    expect(fileName).toBe('data.csv');
    expect(Array.from(bytes.slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);

    const { text, head } = await exportCsv(page);
    expect(head).toEqual([0xef, 0xbb, 0xbf]);
    expect(text.charCodeAt(0)).not.toBe(0xfeff);
    expect(text.startsWith('Id,')).toBe(true);
    // the file is the BOM, then the same text
    expect(Buffer.from(bytes.slice(3)).toString('utf8')).toBe(text);
  });

  test("',' and '.' in an en-US browser: negative numbers as numbers, text that starts like a formula escaped", async ({
    page,
  }) => {
    await page.waitForInfinite();

    const { text } = await exportCsv(page);
    expect(text).toBe(
      lines(
        'Id,Label,Amount,Note',
        "1,'=SUM(A1:A2),-12.5,plain",
        '2,\'+1,3.25,"a, b ""c"""',
        // a value that starts with a line feed: escaped, then quoted
        '3,\'-minus,-0.5,"\'\nstarts with LF"',
        // the full-width equals sign starts a formula too
        "4,'@at,1000,'＝full-width",
        "5,'\ttab,0,",
      ),
    );
  });

  test('escapeFormulas: false writes the text as it is', async ({ page }) => {
    await page.waitForInfinite();

    const { text } = await exportCsv(page, { escapeFormulas: false });
    expect(text.split('\r\n').slice(0, 2)).toEqual([
      'Id,Label,Amount,Note',
      '1,=SUM(A1:A2),-12.5,plain',
    ]);
    expect(text).toContain('4,@at,1000,＝full-width');
  });
});

test.describe('Export: CSV in a de-DE browser', () => {
  test.use({ locale: 'de-DE' });

  test("the defaults follow the locale: ';' between fields and ',' as the decimal mark", async ({
    page,
  }) => {
    await page.waitForInfinite();

    expect(await page.evaluate(() => new Intl.NumberFormat().format(1.5))).toBe(
      '1,5',
    );

    const { text } = await exportCsv(page);
    expect(text).toBe(
      lines(
        'Id;Label;Amount;Note',
        "1;'=SUM(A1:A2);-12,5;plain",
        // quoted for the double quotes only: ',' isn't the separator
        '2;\'+1;3,25;"a, b ""c"""',
        '3;\'-minus;-0,5;"\'\nstarts with LF"',
        "4;'@at;1000;'＝full-width",
        "5;'\ttab;0;",
      ),
    );

    // explicit options win over the locale
    const explicit = await exportCsv(page, {
      separator: ',',
      decimalSeparator: '.',
    });
    expect(explicit.text.split('\r\n')[1]).toBe("1,'=SUM(A1:A2),-12.5,plain");
  });
});

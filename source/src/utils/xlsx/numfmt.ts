// A check of Excel number format codes, so a code Excel can't read is
// dropped (the cell keeps its default format) instead of making Excel repair
// the file. It reads the grammar of ECMA-376 Part 1, 18.8.31, the way Excel
// applies it:
//
//   code     = section *3(";" section)              at most 4 sections
//   section  = *(color / condition) *token          brackets lead the section
//   token    = quoted literal ("…") / escape (\x) / spacing (_x) / fill (*x)
//            / [$…] currency and locale / [h] [mm] [ss] elapsed time
//            / [DBNum1-4] / General / @ / 0 # ? . , % E+ E- e+ e-
//            / y m d h s AM/PM A/P / / / literal characters
//   color    = [Black] [Blue] [Cyan] [Green] [Magenta] [Red] [White] [Yellow]
//            / [Color1] … [Color56]
//   condition = [<op><number>]                     op: < > = <= >= <>
//
// Rules on top of the grammar:
//  - text (@), General, digit placeholders and date / time codes don't mix,
//    except `0` in the fraction of seconds (ss.00);
//  - an exponent (E+) needs digit placeholders on both sides;
//  - a section has at most one fill (*);
//  - ASCII letters other than the codes, and control characters, must be
//    quoted or escaped; digits 1-9 only appear as a fixed fraction
//    denominator (# ?/8).
//  - a code is at most 255 characters.

const COLOR_NAMES = [
  'black',
  'blue',
  'cyan',
  'green',
  'magenta',
  'red',
  'white',
  'yellow',
];
const CONDITION = /^(<=|>=|<>|<|>|=)\s*-?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
const COLOR_INDEX = /^color([1-9]|[1-4][0-9]|5[0-6])$/i;
const ELAPSED = /^(h+|m+|s+)$/i;
const DBNUM = /^dbnum[1-4]$/i;
// characters Excel shows as they are, without quotes
const PLAIN_LITERALS = " $-+()/:!^&'~{}<>=";
const MAX_FORMAT_LENGTH = 255;

function isDigitPlaceholder(char: string) {
  return char === '0' || char === '#' || char === '?';
}

function isDateLetter(lower: string) {
  return (
    lower === 'y' ||
    lower === 'm' ||
    lower === 'd' ||
    lower === 'h' ||
    lower === 's'
  );
}

/**
 * True when Excel can read `code` as a number format.
 */
export function isValidFormatCode(code: string): boolean {
  if (typeof code !== 'string' || !code || code.length > MAX_FORMAT_LENGTH) {
    return false;
  }
  let sections = 1;
  // per-section state
  let leading = true;
  let digits = false;
  let looseDigits = false;
  let date = false;
  let text = false;
  let general = false;
  let fills = 0;
  let afterSeconds = false;
  let inSecondsFraction = false;
  let exponent = false;
  let digitsAfterExponent = false;
  let afterSlash = false;

  const endSection = () => {
    if (exponent && !digitsAfterExponent) {
      return false;
    }
    const kinds =
      (text ? 1 : 0) +
      (general ? 1 : 0) +
      (looseDigits ? 1 : 0) +
      (date ? 1 : 0);
    if (kinds > 1) {
      return false;
    }
    if (text && digits) {
      return false;
    }
    return true;
  };

  const length = code.length;
  let i = 0;
  while (i < length) {
    const char = code[i];
    const charCode = code.charCodeAt(i);
    const lower = char.toLowerCase();
    let isSeconds = false;
    let keepsFraction = false;
    let keepsSlash = false;

    if (charCode < 32) {
      return false;
    }
    if (char === ';') {
      if (!endSection()) {
        return false;
      }
      sections++;
      if (sections > 4) {
        return false;
      }
      leading = true;
      digits = looseDigits = date = text = general = false;
      fills = 0;
      afterSeconds = inSecondsFraction = exponent = digitsAfterExponent = false;
      afterSlash = false;
      i++;
      continue;
    }
    if (char === '[') {
      const close = code.indexOf(']', i + 1);
      if (close === -1) {
        return false;
      }
      const content = code.slice(i + 1, close);
      const contentLower = content.toLowerCase();
      if (
        COLOR_NAMES.indexOf(contentLower) !== -1 ||
        COLOR_INDEX.test(content)
      ) {
        if (!leading) {
          return false;
        }
      } else if (CONDITION.test(content)) {
        if (!leading) {
          return false;
        }
      } else if (content.charAt(0) === '$') {
        leading = false;
      } else if (ELAPSED.test(content)) {
        leading = false;
        date = true;
        isSeconds = contentLower.charAt(0) === 's';
      } else if (DBNUM.test(content)) {
        leading = false;
      } else {
        return false;
      }
      i = close + 1;
      afterSeconds = isSeconds;
      inSecondsFraction = false;
      afterSlash = false;
      continue;
    }

    leading = false;

    if (char === '"') {
      const close = code.indexOf('"', i + 1);
      if (close === -1) {
        return false;
      }
      i = close + 1;
    } else if (char === '\\' || char === '_' || char === '*') {
      if (i + 1 >= length) {
        return false;
      }
      if (char === '*' && ++fills > 1) {
        return false;
      }
      i += 2;
    } else if (char === '@') {
      text = true;
      i++;
    } else if (isDigitPlaceholder(char)) {
      digits = true;
      if (exponent) {
        digitsAfterExponent = true;
      }
      if (inSecondsFraction && char === '0') {
        keepsFraction = true;
      } else {
        looseDigits = true;
      }
      keepsSlash = afterSlash;
      i++;
    } else if (charCode >= 49 && charCode <= 57) {
      // 1-9: only a fixed fraction denominator
      if (!afterSlash) {
        return false;
      }
      keepsSlash = true;
      i++;
    } else if (char === '.') {
      if (afterSeconds) {
        keepsFraction = true;
      }
      i++;
    } else if (char === ',' || char === '%') {
      i++;
    } else if (lower === 'e') {
      const sign = code[i + 1];
      if (sign !== '+' && sign !== '-') {
        return false;
      }
      if (!digits || exponent) {
        return false;
      }
      exponent = true;
      i += 2;
    } else if (
      lower === 'g' &&
      code.slice(i, i + 7).toLowerCase() === 'general'
    ) {
      general = true;
      i += 7;
    } else if (lower === 'a') {
      const ampm = code.slice(i, i + 5).toLowerCase();
      if (ampm === 'am/pm') {
        i += 5;
      } else if (code.slice(i, i + 3).toLowerCase() === 'a/p') {
        i += 3;
      } else {
        return false;
      }
      date = true;
    } else if (isDateLetter(lower)) {
      date = true;
      isSeconds = lower === 's';
      while (i < length && code[i].toLowerCase() === lower) {
        i++;
      }
    } else if (char === '/') {
      keepsSlash = true;
      i++;
    } else if (PLAIN_LITERALS.indexOf(char) !== -1 || charCode >= 128) {
      i++;
    } else {
      return false;
    }

    if (inSecondsFraction || keepsFraction) {
      inSecondsFraction = keepsFraction;
    }
    afterSeconds = isSeconds;
    afterSlash = keepsSlash;
  }
  return endSection();
}

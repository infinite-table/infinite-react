// Translates `Intl.NumberFormat` / `Intl.DateTimeFormat` options into an Excel
// number format code. Only symbols and literal text come from the locale: the
// decimal and group characters are written as Excel's '.' and ',' placeholders,
// which Excel shows in the reader's own locale. Options with no Excel
// equivalent are left out and reported through `onDropped`.

import type { ExcelIntlFormat } from '../../components/InfiniteTable/export/types';

type DroppedCallback = (count: number) => void;

function quote(text: string) {
  if (!text) {
    return '';
  }
  return '"' + text.replace(/"/g, '""') + '"';
}

/**
 * The integer part: n zero placeholders, with a group separator when grouping.
 */
function integerPattern(minimumIntegerDigits: number, grouping: boolean) {
  const n = Math.max(1, Math.min(minimumIntegerDigits || 1, 20));
  if (!grouping) {
    return '0'.repeat(n);
  }
  const digits = '#'.repeat(Math.max(0, 4 - n)) + '0'.repeat(n);
  return (
    digits.slice(0, digits.length - 3) + ',' + digits.slice(digits.length - 3)
  );
}

function fractionPattern(min: number, max: number) {
  if (!(max > 0)) {
    return '';
  }
  const m = Math.max(0, Math.min(min, 30));
  const M = Math.max(m, Math.min(max, 30));
  return '.' + '0'.repeat(m) + '#'.repeat(M - m);
}

const NUMBER_PART_TYPES: Record<string, true> = {
  integer: true,
  group: true,
  decimal: true,
  fraction: true,
  exponentSeparator: true,
  exponentInteger: true,
  exponentMinusSign: true,
  nan: true,
  infinity: true,
};

function affixText(
  parts: Intl.NumberFormatPart[],
  onPercent: () => void,
): string {
  let result = '';
  let literal = '';
  const flush = () => {
    if (literal) {
      result += quote(literal);
      literal = '';
    }
  };
  for (const part of parts) {
    if (part.type === 'percentSign') {
      flush();
      result += '%';
      onPercent();
    } else if (part.type === 'minusSign' || part.type === 'plusSign') {
      // signs are written by the sections
    } else {
      literal += part.value;
    }
  }
  flush();
  return result;
}

function numberCode(
  format: Extract<ExcelIntlFormat, { number: Intl.NumberFormatOptions }>,
  dropped: () => void,
): string | undefined {
  const options = format.number ?? {};
  let formatter: Intl.NumberFormat;
  try {
    formatter = new Intl.NumberFormat(format.locale, options);
  } catch {
    dropped();
    return undefined;
  }
  const resolved =
    formatter.resolvedOptions() as Intl.ResolvedNumberFormatOptions & {
      roundingIncrement?: number;
      roundingMode?: string;
      useGrouping?: boolean | string;
    };

  if (options.notation === 'compact') {
    dropped();
    return undefined;
  }
  if (
    options.minimumSignificantDigits !== undefined ||
    options.maximumSignificantDigits !== undefined
  ) {
    dropped();
  }
  const anyOptions = options as Record<string, unknown>;
  if (
    (anyOptions.roundingMode !== undefined &&
      anyOptions.roundingMode !== 'halfExpand') ||
    (anyOptions.roundingIncrement !== undefined &&
      anyOptions.roundingIncrement !== 1)
  ) {
    dropped();
  }
  if (resolved.numberingSystem && resolved.numberingSystem !== 'latn') {
    dropped();
  }

  const grouping =
    (resolved.useGrouping as unknown) !== false &&
    (resolved.useGrouping as unknown) !== 'false';
  const minFraction = resolved.minimumFractionDigits ?? 0;
  const maxFraction = resolved.maximumFractionDigits ?? 0;
  const notation = options.notation;

  let core: string;
  if (notation === 'scientific' || notation === 'engineering') {
    const fraction = fractionPattern(
      minFraction,
      Math.max(maxFraction, minFraction),
    );
    core = (notation === 'engineering' ? '##0' : '0') + fraction + 'E+00';
  } else {
    const integer = integerPattern(
      resolved.minimumIntegerDigits ?? 1,
      grouping,
    );
    if (
      minFraction === 0 &&
      maxFraction > 0 &&
      !grouping &&
      resolved.style !== 'percent' &&
      (resolved.minimumIntegerDigits ?? 1) === 1
    ) {
      // '0.##' shows a trailing point on whole numbers in Excel
      core = 'General';
    } else {
      core = integer + fractionPattern(minFraction, maxFraction);
    }
  }

  // the literal text around the number (currency, unit, percent sign) and its side
  let parts: Intl.NumberFormatPart[];
  try {
    parts = formatter.formatToParts(1234.5);
  } catch {
    parts = [];
  }
  let first = -1;
  let last = -1;
  parts.forEach((part, i) => {
    if (NUMBER_PART_TYPES[part.type]) {
      if (first === -1) {
        first = i;
      }
      last = i;
    }
  });
  let hasPercent = false;
  const onPercent = () => {
    hasPercent = true;
  };
  let before = first === -1 ? '' : affixText(parts.slice(0, first), onPercent);
  let after = first === -1 ? '' : affixText(parts.slice(last + 1), onPercent);
  if (resolved.style === 'percent' && !hasPercent) {
    after += '%';
  }
  if (core === 'General' && (before || after)) {
    core = integerPattern(resolved.minimumIntegerDigits ?? 1, grouping);
  }

  const prefix = format.prefix ? quote(format.prefix) : '';
  const suffix = format.suffix ? quote(format.suffix) : '';
  before = prefix + before;
  after = after + suffix;
  const section = before + core + after;

  const sign = options.signDisplay;
  if (options.currencySign === 'accounting' && resolved.style === 'currency') {
    return `${section};(${section})`;
  }
  if (sign === 'always') {
    return `+${section};-${section};+${section}`;
  }
  if (sign === 'exceptZero') {
    return `+${section};-${section};${section}`;
  }
  if (sign === 'never') {
    return `${section};${section}`;
  }
  return section;
}

function dateCode(
  format: Extract<ExcelIntlFormat, { date: Intl.DateTimeFormatOptions }>,
  dropped: () => void,
): string | undefined {
  const options = format.date ?? {};
  let formatter: Intl.DateTimeFormat;
  try {
    formatter = new Intl.DateTimeFormat(format.locale, options);
  } catch {
    dropped();
    return undefined;
  }
  const resolved = formatter.resolvedOptions();
  if (options.timeZone !== undefined) {
    // the file holds wall-clock values; a time zone can't be applied there
    dropped();
  }
  if (
    resolved.calendar &&
    resolved.calendar !== 'gregory' &&
    resolved.calendar !== 'iso8601'
  ) {
    dropped();
  }
  if (resolved.numberingSystem && resolved.numberingSystem !== 'latn') {
    dropped();
  }

  // Saturday 3 February 2001, 04:05:06.789: every field differs from the others
  const sample = new Date(2001, 1, 3, 4, 5, 6, 789);
  // the parts are read with Latin digits, so numeric fields can be told
  // from month and weekday names
  let parts: Intl.DateTimeFormatPart[];
  try {
    parts = (
      resolved.numberingSystem && resolved.numberingSystem !== 'latn'
        ? new Intl.DateTimeFormat(format.locale, {
            ...options,
            numberingSystem: 'latn',
          })
        : formatter
    ).formatToParts(sample);
  } catch {
    dropped();
    return undefined;
  }

  const monthName = (month: 'long' | 'short' | 'narrow') => {
    try {
      return new Intl.DateTimeFormat(format.locale, {
        month,
        timeZone: options.timeZone,
      }).format(sample);
    } catch {
      return '';
    }
  };
  const weekdayName = (weekday: 'long' | 'short' | 'narrow') => {
    try {
      return new Intl.DateTimeFormat(format.locale, {
        weekday,
        timeZone: options.timeZone,
      }).format(sample);
    } catch {
      return '';
    }
  };

  type Token = { kind: 'code' | 'literal'; text: string; type: string };
  const tokens: Token[] = [];

  for (let i = 0; i < parts.length; i++) {
    const part = parts[i];
    const value = part.value;
    switch (part.type) {
      case 'year':
        tokens.push({
          kind: 'code',
          text: value.length <= 2 ? 'yy' : 'yyyy',
          type: 'year',
        });
        break;
      case 'month': {
        let code: string;
        if (/^\d+$/.test(value)) {
          code = value.length >= 2 ? 'mm' : 'm';
        } else if (value === monthName('long')) {
          code = 'mmmm';
        } else if (value === monthName('narrow') && value.length === 1) {
          code = 'mmmmm';
        } else {
          code = 'mmm';
        }
        tokens.push({ kind: 'code', text: code, type: 'month' });
        break;
      }
      case 'day':
        tokens.push({
          kind: 'code',
          text: value.length >= 2 ? 'dd' : 'd',
          type: 'day',
        });
        break;
      case 'weekday':
        tokens.push({
          kind: 'code',
          text: value === weekdayName('long') ? 'dddd' : 'ddd',
          type: 'weekday',
        });
        break;
      case 'hour':
        tokens.push({
          kind: 'code',
          text: value.length >= 2 ? 'hh' : 'h',
          type: 'hour',
        });
        break;
      case 'minute':
        tokens.push({ kind: 'code', text: 'mm', type: 'minute' });
        break;
      case 'second':
        tokens.push({ kind: 'code', text: 'ss', type: 'second' });
        break;
      case 'fractionalSecond': {
        // the literal before it is the locale's decimal mark: Excel writes '.'
        const previous = tokens[tokens.length - 1];
        if (previous && previous.kind === 'literal') {
          tokens.pop();
        }
        tokens.push({
          kind: 'code',
          text: '.' + '0'.repeat(Math.min(value.length, 3)),
          type: 'fraction',
        });
        break;
      }
      case 'dayPeriod':
        if (
          /^(am|pm|a\.m\.|p\.m\.)$/i.test(value.trim()) ||
          value === 'AM' ||
          value === 'PM'
        ) {
          tokens.push({ kind: 'code', text: 'AM/PM', type: 'dayPeriod' });
        } else {
          // another day period ('in the morning'): Excel only has AM / PM
          tokens.push({ kind: 'code', text: 'AM/PM', type: 'dayPeriod' });
          dropped();
        }
        break;
      case 'literal':
        tokens.push({ kind: 'literal', text: value, type: 'literal' });
        break;
      default:
        // era, timeZoneName, relatedYear, yearName: no Excel code
        tokens.push({ kind: 'code', text: '', type: part.type });
        dropped();
        break;
    }
  }

  // Excel reads a lone 'mm' as the month: keep a minute only next to an hour
  // or a second
  const codeTokens = tokens.filter((t) => t.kind === 'code');
  for (let i = 0; i < codeTokens.length; i++) {
    const token = codeTokens[i];
    if (token.type !== 'minute') {
      continue;
    }
    const prev = codeTokens[i - 1];
    const next = codeTokens[i + 1];
    const ok =
      (prev && prev.type === 'hour') || (next && next.type === 'second');
    if (!ok) {
      token.text = '';
      dropped();
    }
  }
  // a literal is written only between two written codes, or before the first
  // / after the last written code; the literals next to a removed part go
  // with it
  let code = '';
  let literal = '';
  let previousCode: Token | undefined;
  let wroteCode = false;
  for (const token of tokens) {
    if (token.kind === 'literal') {
      literal += token.text;
      continue;
    }
    const keepLiteral =
      literal && token.text && (!previousCode || previousCode.text);
    if (keepLiteral) {
      code += quote(literal);
    }
    literal = '';
    if (token.text) {
      code += token.text;
      wroteCode = true;
    }
    previousCode = token;
  }
  if (literal && previousCode && previousCode.text) {
    code += quote(literal);
  }
  return wroteCode ? code : undefined;
}

/**
 * The Excel format code for `Intl` options, or undefined when nothing could be
 * translated. `onDropped` is called once when any option had to be left out.
 */
export function intlToExcelFormat(
  format: ExcelIntlFormat,
  onDropped: DroppedCallback,
): string | undefined {
  let droppedCount = 0;
  const dropped = () => {
    droppedCount++;
  };
  let code: string | undefined;
  if ('number' in format && format.number) {
    code = numberCode(format, dropped);
  } else if ('date' in format && format.date) {
    code = dateCode(format, dropped);
  } else {
    dropped();
  }
  if (droppedCount) {
    onDropped(1);
  }
  return code;
}

import { useMemo } from 'react';

/** The most fraction digits `Intl.NumberFormat` takes everywhere the library runs. */
const allFractionDigits = 20;

/**
 * `formatOptions` that show every fraction digit a number has (`1.23456`, not the default
 * `1.235`), so the input shows the value it keeps (UIC-NUMBER-FIELD-1.2). Options that limit the
 * digits themselves (`maximumFractionDigits`, significant digits, a rounding increment or compact
 * notation) are the caller's and stay as they are.
 */
export function toShownFormatOptions(
  options: Intl.NumberFormatOptions | undefined,
): Intl.NumberFormatOptions {
  if (
    options &&
    (options.maximumFractionDigits !== undefined ||
      options.maximumSignificantDigits !== undefined ||
      options.roundingIncrement !== undefined ||
      options.notation === 'compact')
  ) {
    return options;
  }
  return { ...options, maximumFractionDigits: allFractionDigits };
}

/** `toShownFormatOptions`, kept for the life of the caller's options object. */
export function useShownFormatOptions(
  options: Intl.NumberFormatOptions | undefined,
): Intl.NumberFormatOptions {
  return useMemo(() => toShownFormatOptions(options), [options]);
}

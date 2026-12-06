import { useMemo } from 'react';

/**
 * The most fraction digits `Intl.NumberFormat` takes everywhere the library runs; a percent shows
 * the value times 100, so two fewer (React Aria's parser reads at most 18 there) are as many.
 */
const allFractionDigits = 20;
const allPercentDigits = 18;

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
  const maximumFractionDigits = options?.style === 'percent' ? allPercentDigits : allFractionDigits;
  return { ...options, maximumFractionDigits };
}

/** `toShownFormatOptions`, kept for the life of the caller's options object. */
export function useShownFormatOptions(
  options: Intl.NumberFormatOptions | undefined,
): Intl.NumberFormatOptions {
  return useMemo(() => toShownFormatOptions(options), [options]);
}

/** Whether number format options limit the digits themselves, so a caller keeps them as they are. */
export function limitsDigits(options: Intl.NumberFormatOptions | undefined): boolean {
  return (
    options !== undefined &&
    (options.maximumFractionDigits !== undefined ||
      options.maximumSignificantDigits !== undefined ||
      options.roundingIncrement !== undefined ||
      options.notation === 'compact')
  );
}

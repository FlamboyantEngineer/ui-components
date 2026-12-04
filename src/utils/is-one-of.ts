/**
 * Whether `value` is one of `options`, narrowing it to their type, so a string a control reports
 * becomes a known option without asserting its type.
 */
export function isOneOf<T extends string>(options: readonly T[], value: unknown): value is T {
  return options.some((option) => option === value);
}

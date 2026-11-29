import type { AriaAttributes } from 'react';

const rangeKeys = ['aria-valuemin', 'aria-valuemax', 'aria-valuenow'] as const;

/** ARIA decimals have no exponent. Expand only the attributes that need a different DOM spelling. */
export function expandAriaRange(
  range: Pick<AriaAttributes, (typeof rangeKeys)[number]>,
): Record<string, string> | undefined {
  let attributes: Record<string, string> | undefined;
  for (const key of rangeKeys) {
    const value = range[key];
    if (value === undefined) continue;
    const [coefficient = '', exponent] = String(Math.abs(value)).split('e');
    if (exponent === undefined) continue;
    const digits = coefficient.replace('.', '');
    const point = 1 + Number(exponent);
    // JavaScript uses a positive exponent only above 20, beyond its significant digits.
    const plain = point > 0 ? digits.padEnd(point, '0') : `0.${'0'.repeat(-point)}${digits}`;
    (attributes ??= {})[key] = value < 0 ? `-${plain}` : plain;
  }
  return attributes;
}

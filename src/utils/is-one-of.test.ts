import { describe, expect, it } from 'vitest';
import { isOneOf } from './is-one-of.js';

const formats = ['hex', 'rgb'] as const;

describe('isOneOf', () => {
  it('UIC-IS-ONE-OF-1.1 accepts an option and refuses anything else', () => {
    expect(isOneOf(formats, 'rgb')).toBe(true);
    expect(isOneOf(formats, 'hsl')).toBe(false);
    expect(isOneOf(formats, null)).toBe(false);
    expect(isOneOf(formats, 3)).toBe(false);
  });
});

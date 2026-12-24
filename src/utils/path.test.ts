import { describe, expect, it } from 'vitest';
import { formatPath, PATH_SEPARATOR } from './path.js';

describe('formatPath', () => {
  it('UIC-PATH-FORMAT-1.1 joins trimmed nonblank labels with one separator, keeping array entries whole', () => {
    const labels = Object.freeze([' Garden ', '', 'Herbs', 'basil.txt']);
    expect(PATH_SEPARATOR).toBe('/');
    expect(formatPath(labels)).toBe('Garden/Herbs/basil.txt');
    expect(formatPath('Garden//Herbs/ ')).toBe('Garden/Herbs');
    expect(formatPath(['https://example.test/a', 'Lines 1 to 2'])).toBe(
      'https://example.test/a/Lines 1 to 2',
    );
    expect(formatPath(['North/South', 'East/West'])).toBe('North/South/East/West');
    expect(formatPath(['<b>', 'a & b'])).toBe('<b>/a & b');
    expect(labels).toEqual([' Garden ', '', 'Herbs', 'basil.txt']);
  });

  it('UIC-PATH-FORMAT-1.2 roots paths and reads empty paths as the root, empty or a fallback', () => {
    expect(formatPath(['Garden', 'Herbs'], { rooted: true })).toBe('/Garden/Herbs');
    expect(formatPath(' /Garden//Herbs/ ', { rooted: true })).toBe('/Garden/Herbs');
    expect(formatPath([], { rooted: true })).toBe('/');
    expect(formatPath(null)).toBe('');
    expect(formatPath(undefined, { rooted: true })).toBe('/');
    expect(formatPath('  ')).toBe('');
    expect(formatPath([], { emptyLabel: 'Everywhere' })).toBe('Everywhere');
    expect(formatPath([], { rooted: true, emptyLabel: 'Unsorted' })).toBe('Unsorted');
  });
});

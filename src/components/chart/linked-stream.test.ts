import { describe, expect, it } from 'vitest';
import { appendLinkedSamples } from './linked-stream.js';

const at = (...xs: number[]) => xs.map((x) => ({ x, y: x }));

describe('UIC-CHART-19.1 appendLinkedSamples', () => {
  it('appends in x order and leaves out samples older than the last held', () => {
    expect(appendLinkedSamples(at(0, 1), at(0.5, 2, 3)).map((s) => s.x)).toEqual([0, 1, 2, 3]);
    expect(appendLinkedSamples([], at(4)).map((s) => s.x)).toEqual([4]);
  });

  it('keeps the last samples, the last span of x, or both', () => {
    const samples = at(0, 1, 2, 3);
    expect(appendLinkedSamples(samples, at(4), { keepLast: 2 }).map((s) => s.x)).toEqual([3, 4]);
    expect(appendLinkedSamples(samples, at(4), { keepSpan: 2.5 }).map((s) => s.x)).toEqual([
      2, 3, 4,
    ]);
    expect(
      appendLinkedSamples(samples, at(4), { keepLast: 4, keepSpan: 1 }).map((s) => s.x),
    ).toEqual([3, 4]);
  });
});

import { describe, expect, it } from 'vitest';
import { easeGlide, resolveGlideDuration } from './transcript-motion.js';

/** How fast the glide moves at `at`, in glide lengths per glide time. */
const speed = (at: number) => (easeGlide(at + 0.001) - easeGlide(at)) / 0.001;

describe('transcript glide', () => {
  it('UIC-CHAT-TRANSCRIPT-1.5 speeds up, travels at full speed, then slows to a stop without overshooting', () => {
    expect(easeGlide(0)).toBe(0);
    expect(easeGlide(1)).toBe(1);
    expect(easeGlide(0.5)).toBeCloseTo(0.5, 10);
    // Symmetric: the slowing mirrors the speeding up.
    expect(easeGlide(0.2) + easeGlide(0.8)).toBeCloseTo(1, 10);
    // Each ramp lasts six thirteenths of the glide; full speed holds in between.
    expect(speed(0.05)).toBeLessThan(speed(0.4));
    expect(speed(0.48)).toBeCloseTo(speed(0.5), 2);
    expect(speed(0.5)).toBeCloseTo(13 / 7, 2);
    expect(speed(0.95)).toBeLessThan(speed(0.6));
    for (let at = 0; at < 1; at += 0.05) expect(easeGlide(at)).toBeLessThanOrEqual(1);
  });

  it('UIC-CHAT-TRANSCRIPT-1.5 lasts longer over a longer distance, within its bounds', () => {
    expect(resolveGlideDuration(0)).toBe(292.5);
    expect(resolveGlideDuration(400)).toBeCloseTo(312, 5);
    expect(resolveGlideDuration(-400)).toBeCloseTo(312, 5);
    expect(resolveGlideDuration(5000)).toBe(520);
  });
});

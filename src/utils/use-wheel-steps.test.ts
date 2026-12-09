import { describe, expect, it } from 'vitest';
import { createWheelStepCounter } from './use-wheel-steps.js';

describe('createWheelStepCounter', () => {
  it('UIC-ZOOM-CONTROL-1.11 UIC-CHART-14.1 adds pixels up to a step and steps once per line or page event', () => {
    const count = createWheelStepCounter();
    expect(count(-20)).toBeNull();
    expect(count(-30)).toBe(1);
    expect(count(48, 0)).toBeNull();
    // A line wheel steps at once and starts the pixel travel afresh.
    expect(count(48, 1)).toBe(-1);
    expect(count(-3 * 16, 1)).toBe(1);
    expect(count(-800, 2)).toBe(1);
    expect(count(0, 1)).toBeNull();
    expect(count(-20)).toBeNull();
  });
});

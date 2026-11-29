import { clamp } from '../../utils/clamp.js';
import type { ProgressBarTone } from './progress-bar.js';

/** Where a meter's regions end and which one is best, as on the HTML `meter` element. */
export interface MeterThresholds {
  /** The upper end of the low region. Defaults to the minimum. */
  low?: number | undefined;
  /** The lower end of the high region. Defaults to the maximum. */
  high?: number | undefined;
  /** The best value, whose region is `success`. Defaults to the range midpoint. */
  optimum?: number | undefined;
}

/** Where a value sits: below the low boundary, above the high one, or between them. */
function findRegion(value: number, low: number, high: number): 'low' | 'middle' | 'high' {
  if (value < low) return 'low';
  return value > high ? 'high' : 'middle';
}

/**
 * The tone the HTML `meter` element's regions give a value. The region holding `optimum` is good
 * (`success`). With the optimum between the boundaries, the low and high regions are worse
 * (`warning`); with it in the low or high region, the middle is worse and the far region worst
 * (`danger`). A value on a boundary counts as the middle. Without any threshold there is no tone.
 */
export function resolveMeterTone(
  range: { value: number; minValue: number; maxValue: number },
  { low, high, optimum }: MeterThresholds,
): Exclude<ProgressBarTone, 'neutral'> | undefined {
  if (low === undefined && high === undefined && optimum === undefined) return undefined;
  const { value, minValue, maxValue } = range;
  const lowBoundary = clamp(low ?? minValue, minValue, maxValue);
  const highBoundary = clamp(high ?? maxValue, lowBoundary, maxValue);
  const sum = minValue + maxValue;
  const midpoint = Number.isFinite(sum) ? sum / 2 : minValue / 2 + maxValue / 2;
  const best = findRegion(
    clamp(optimum ?? midpoint, minValue, maxValue),
    lowBoundary,
    highBoundary,
  );
  const current = findRegion(value, lowBoundary, highBoundary);
  if (current === best) return 'success';
  return best === 'middle' || current === 'middle' ? 'warning' : 'danger';
}

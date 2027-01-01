// Where a channel is read: the edges of its clock channel, moved by a delay, and the points drawn
// there on the level the channel holds (specs/CHART.md, UIC-CHART-18.6).

import type { ScaleInterval } from '../../utils/linear-scale.js';
import { findStart } from './linked-channel.js';
import { type LinkedChartClockEdge, solidLevel, type StateModel } from './linked-states.js';
import type { StateSample } from './state-runs.js';

/** What the edges of a clock are read from: its samples, its state model and its home range. */
interface ClockSource {
  samples: readonly StateSample[];
  states: StateModel | undefined;
  /** The y range the middle of an amplitude clock is found in. */
  domain: ScaleInterval;
}

const sideOf = (clock: ClockSource, middle: number) => (sample: StateSample) => {
  const y = clock.states ? solidLevel(clock.states, sample.state) : sample.y;
  return y === undefined || y === null || !Number.isFinite(y) ? undefined : y - middle;
};

const isWanted = (edge: LinkedChartClockEdge, rising: boolean) =>
  edge === 'both' || (edge === 'rising') === rising;

/** The window of samples around `range`, reaching past samples exactly on the middle. */
function windowOf(clock: ClockSource, range: ScaleInterval, side: ReturnType<typeof sideOf>) {
  const { samples } = clock;
  let start = Math.max(0, findStart(samples, range[0]) - 1);
  let end = findStart(samples, range[1]);
  while (samples[end]?.x === range[1]) end++;
  const isOn = (at: number) => {
    const sample = samples[at];
    return sample !== undefined && side(sample) === 0;
  };
  while (start > 0 && isOn(start)) start--;
  while (isOn(end)) end++;
  return samples.slice(start, end + 1);
}

/**
 * The x of each wanted edge in `range`: where the trace crosses the middle of its range, at the
 * sample for a state clock (a solid state's level counts however it draws), interpolated for an
 * amplitude, or at the first sample exactly on the middle.
 */
export function findClockEdges(
  clock: ClockSource,
  edge: LinkedChartClockEdge,
  range: ScaleInterval,
): number[] {
  const middle = clock.states ? clock.states.middle : (clock.domain[0] + clock.domain[1]) / 2;
  const side = sideOf(clock, middle);
  const found: number[] = [];
  let before: { side: number; sample: StateSample } | undefined;
  let reached: number | undefined;
  for (const sample of windowOf(clock, range, side)) {
    const now = side(sample);
    if (now === undefined) {
      before = undefined;
      reached = undefined;
      continue;
    }
    if (now === 0) {
      reached ??= sample.x;
      continue;
    }
    if (before && before.side < 0 !== now < 0 && isWanted(edge, now > 0)) {
      const { x } = before.sample;
      const at = clock.states
        ? sample.x
        : (reached ?? x + (before.side / (before.side - now)) * (sample.x - x));
      if (at >= range[0] && at <= range[1]) found.push(at);
    }
    before = { side: now, sample };
    reached = undefined;
  }
  return found;
}

// The names written in a state channel's runs and the points where it is sampled, in plot
// coordinates (specs/CHART.md, UIC-CHART-18.3, 18.6).

import { firstGrapheme } from '../../utils/graphemes.js';
import { findClockEdges } from './clock-edges.js';
import { readSourceSample } from './cursor-sampling.js';
import type { DrawnChannel } from './linked-model.js';
import {
  isFloatingState,
  type LinkedChartSampleShape,
  type StateModel,
  writeStateSample,
} from './linked-states.js';
import { segmentBand, segmentPoint, type StateRun } from './state-runs.js';

/** The width of a text as the names draw it, in pixels. */
export type MeasureText = (text: string) => number;

interface StateName {
  key: string;
  text: string;
  x: number;
  y: number;
  state: number | undefined;
  /** Steps write above their level, or below it at the plot's top; segments in their middle. */
  place: 'above' | 'below' | 'middle';
}

/** The height a name takes above its level, in pixels. */
const nameHeight = 12;

function stepNames(runs: readonly StateRun[], lane: DrawnChannel, measure: MeasureText) {
  const model = lane.model;
  if (!model) return [];
  const top = lane.y.range[1];
  return runs.flatMap((run, index): StateName[] => {
    const text = run.state === undefined ? undefined : model.states[run.state]?.label;
    if (text === undefined || measure(text) + 8 > run.to - run.from) return [];
    const level = lane.y.map(model.levels[run.state ?? -1] ?? Number.NaN);
    if (!Number.isFinite(level)) return [];
    const place = level - nameHeight - 2 < top ? 'below' : 'above';
    const y = place === 'above' ? level - 3 : level + 3;
    return [{ key: String(index), text, x: run.from + 4, y, state: run.state, place }];
  });
}

/** A segment's text: a state's name, else its value; a name too long shortens to its letter. */
function segmentText(run: StateRun, lane: DrawnChannel & { model: StateModel }, room: number) {
  const { model } = lane;
  const names = lane.channel.stateNames !== 'hidden';
  if (run.state !== undefined && !names) return undefined;
  const text = writeStateSample(model, run, lane.radix);
  if (text === null) return undefined;
  return { text, short: run.state === undefined ? undefined : firstGrapheme(text), room };
}

function segmentNames(runs: readonly StateRun[], lane: DrawnChannel, measure: MeasureText) {
  const { model } = lane;
  if (!model) return [];
  const [left, right] = lane.x.range;
  const { middle } = segmentBand(lane.y);
  return runs.flatMap((run, index): StateName[] => {
    const point = segmentPoint(run);
    const pad = 2 * point + 4;
    const width = run.to - run.from;
    if (isFloatingState(model, run.state) || width <= pad) return [];
    const found = segmentText(run, { ...lane, model }, width - pad);
    if (!found) return [];
    // A value never shortens: the first digit of 0xA5 or 165 would read as another value.
    const text = measure(found.text) <= found.room ? found.text : found.short;
    if (text === undefined || measure(text) > found.room) return [];
    // Centred in what is visible of the segment, so a long run keeps its name in view.
    const half = measure(text) / 2;
    const lowest = run.from + point + 2 + half;
    const highest = Math.max(lowest, run.to - point - 2 - half);
    const centre = (Math.max(run.from, left) + Math.min(run.to, right)) / 2;
    const x = Math.min(highest, Math.max(lowest, centre));
    return [{ key: String(index), text, x, y: middle, state: run.state, place: 'middle' }];
  });
}

/** The names of a state lane's runs that fit them, unless its channel hides them. */
export function placeStateNames(lane: DrawnChannel, measure: MeasureText): StateName[] {
  const runs = lane.states?.runs ?? [];
  if (lane.model?.style === 'segments') return segmentNames(runs, lane, measure);
  return lane.channel.stateNames === 'hidden' ? [] : stepNames(runs, lane, measure);
}

interface SamplePoint {
  x: number;
  y: number;
  state: number | undefined;
}

/** Points closer than this crowd into a bar: none draws until the reader zooms in. */
const pointSpacing = 4;

/**
 * Where `lane` is read: a point at each chosen edge of its clock in view, moved by the delay, on
 * the level the lane holds there; none on a floating state or a gap.
 */
export function placeSamplePoints(lane: DrawnChannel, lanes: readonly DrawnChannel[]) {
  const sampling = lane.channel.sampling;
  const clock = sampling && lanes.find((other) => other.channel.id === sampling.clock);
  if (!sampling || !clock) return [];
  const delay = Number.isFinite(sampling.delay) ? (sampling.delay ?? 0) : 0;
  const [low, high] = lane.x.domain;
  const source = { samples: clock.source, states: clock.model, domain: clock.y.domain };
  const edges = findClockEdges(source, sampling.edge ?? 'rising', [low - delay, high - delay]);
  const [left, right] = lane.x.range;
  if (edges.length > Math.abs(right - left) / pointSpacing) return [];
  return edges.flatMap((edge): SamplePoint[] => {
    const at = edge + delay;
    const reading = readSourceSample(lane, at);
    if (!reading || reading.y === null) return [];
    if (lane.model && isFloatingState(lane.model, reading.state)) return [];
    const x = lane.x.map(at);
    const y = lane.y.map(reading.y);
    return Number.isFinite(x) && Number.isFinite(y) ? [{ x, y, state: reading.state }] : [];
  });
}

/** A sampling point's outline around `(x, y)`, about 6 px across. */
export function samplePointPath(shape: LinkedChartSampleShape, x: number, y: number): string {
  const r = 3;
  const at = (dx: number, dy: number) => `${x + dx},${y + dy}`;
  const polygon = (points: ReadonlyArray<readonly [number, number]>) =>
    'M' + points.map(([dx, dy]) => at(dx, dy)).join(' L') + ' Z';
  switch (shape) {
    case 'square':
      return polygon([
        [-r, -r],
        [r, -r],
        [r, r],
        [-r, r],
      ]);
    case 'diamond':
      return polygon([
        [0, -r * 1.35],
        [r * 1.35, 0],
        [0, r * 1.35],
        [-r * 1.35, 0],
      ]);
    case 'triangle':
      return polygon([
        [0, -r * 1.3],
        [r * 1.3, r * 1.04],
        [-r * 1.3, r * 1.04],
      ]);
    case 'cross':
      return `M${at(-r, -r)} L${at(r, r)} M${at(-r, r)} L${at(r, -r)}`;
    case 'tick':
      return `M${at(0, -r * 1.7)} L${at(0, r * 1.7)}`;
    case 'circle':
      return `M${at(-r, 0)} a${r},${r} 0 1,0 ${2 * r},0 a${r},${r} 0 1,0 ${-2 * r},0`;
  }
}

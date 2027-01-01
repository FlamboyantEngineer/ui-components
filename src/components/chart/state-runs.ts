// A state channel's runs in plot coordinates and the paths that draw them as steps or segments,
// reduced to what a pixel column can show (specs/CHART.md, UIC-CHART-18.2).

import type { LinearScale } from '../../utils/linear-scale.js';
import { roundCoordinate } from './chart-layout.js';
import { isFloatingState, type StateModel } from './linked-states.js';

/** A sample of a state channel as the chart holds it: its state or bus value, if any. */
export interface StateSample {
  x: number;
  y: number | null;
  state?: number | undefined;
  value?: number | bigint | undefined;
}

/** A run of one state or bus value, from its first sample to the next run's, in plot x. */
export interface StateRun {
  from: number;
  to: number;
  state: number | undefined;
  value: number | bigint | undefined;
}

const sameRun = (run: StateRun, sample: StateSample) =>
  run.state === sample.state && run.value === undefined && sample.value === undefined;

/**
 * The window's runs, consecutive samples of one state merged (a bus starts one at every value:
 * two equal bytes are two words). The last run lasts to `hold`, the newest sample of every channel.
 */
export function findStateRuns(
  window: readonly StateSample[],
  x: LinearScale,
  hold: number | undefined,
): StateRun[] {
  const runs: StateRun[] = [];
  for (const sample of window) {
    const from = x.map(sample.x);
    if (!Number.isFinite(from)) continue;
    const last = runs.at(-1);
    if (last && sameRun(last, sample)) continue;
    if (last) last.to = from;
    runs.push({ from, to: from, state: sample.state, value: sample.value });
  }
  const last = runs.at(-1);
  if (last && hold !== undefined) {
    const end = x.map(hold);
    if (Number.isFinite(end)) last.to = Math.max(last.to, end);
  }
  return runs;
}

const point = (x: number, y: number) => roundCoordinate(x) + ',' + roundCoordinate(y);

/** Paths by key, appended to as runs arrive. */
function createPathSet() {
  const paths = new Map<string, string[]>();
  return {
    add(key: string, d: string) {
      const list = paths.get(key);
      if (list) list.push(d);
      else paths.set(key, [d]);
    },
    entries: () => [...paths].map(([key, parts]) => ({ key, d: parts.join(' ') })),
  };
}

/** A run's key among the paths: its state's index, or `value` for a bus value. */
const runKey = (run: Pick<StateRun, 'state'>) =>
  run.state === undefined ? 'value' : String(run.state);

/** Steps: a level per state, and the edges between them, merged within one pixel column. */
export function drawSteps(runs: readonly StateRun[], model: StateModel, y: LinearScale) {
  const levels = createPathSet();
  const edges: string[] = [];
  let edge: { at: number; low: number; high: number } | undefined;
  const flush = () => {
    if (edge) edges.push('M' + point(edge.at, edge.low) + ' V' + roundCoordinate(edge.high));
    edge = undefined;
  };
  const levelOf = (state: number | undefined) =>
    state === undefined ? Number.NaN : y.map(model.levels[state] ?? Number.NaN);
  runs.forEach((run, index) => {
    const ly = levelOf(run.state);
    if (!Number.isFinite(ly)) return flush();
    const before = levelOf(runs[index - 1]?.state);
    if (Number.isFinite(before)) {
      const low = Math.max(before, ly);
      const high = Math.min(before, ly);
      if (edge && Math.abs(edge.at - run.from) < 1) {
        edge.low = Math.max(edge.low, low);
        edge.high = Math.min(edge.high, high);
      } else {
        flush();
        edge = { at: run.from, low, high };
      }
    }
    if (run.to - run.from < 1) return;
    flush();
    levels.add(runKey(run), 'M' + point(run.from, ly) + ' H' + roundCoordinate(run.to));
  });
  flush();
  return { levels: levels.entries(), edges: edges.join(' ') };
}

/** The band segments draw in: around the plot's middle, at most 10 px either way. */
export function segmentBand(y: LinearScale) {
  const middle = y.map(0.5);
  const half = Math.min(10, Math.max(4, Math.abs(y.range[0] - y.range[1]) / 2 - 4));
  return { middle, top: middle - half, bottom: middle + half };
}

/** How far a segment's ends point in: half its width, at most 3 px. */
export const segmentPoint = (run: StateRun) => Math.min(3, (run.to - run.from) / 2);

/**
 * Segments: each run a band pointed at its ends, a floating run a middle line, and runs under 2 px
 * a vertical line, one for each pixel column, the last run there drawn.
 */
export function drawSegments(runs: readonly StateRun[], model: StateModel, y: LinearScale) {
  const shapes = createPathSet();
  const floating = createPathSet();
  const lines = createPathSet();
  const { middle, top, bottom } = segmentBand(y);
  let line: { at: number; key: string } | undefined;
  const flush = () => {
    if (line) lines.add(line.key, 'M' + point(line.at, top) + ' V' + roundCoordinate(bottom));
    line = undefined;
  };
  for (const run of runs) {
    if (run.state === undefined && (run.value === undefined || model.bits === undefined)) continue;
    const key = runKey(run);
    const width = run.to - run.from;
    if (isFloatingState(model, run.state)) {
      flush();
      floating.add(key, 'M' + point(run.from, middle) + ' H' + roundCoordinate(run.to));
    } else if (width < 2) {
      if (line && Math.floor(line.at) !== Math.floor(run.from)) flush();
      line = { at: run.from, key };
    } else {
      flush();
      const p = segmentPoint(run);
      const outline = [
        [run.from, middle],
        [run.from + p, top],
        [run.to - p, top],
        [run.to, middle],
        [run.to - p, bottom],
        [run.from + p, bottom],
      ] as const;
      shapes.add(key, 'M' + outline.map(([px, py]) => point(px, py)).join(' L') + ' Z');
    }
  }
  flush();
  return { shapes: shapes.entries(), floating: floating.entries(), lines: lines.entries() };
}

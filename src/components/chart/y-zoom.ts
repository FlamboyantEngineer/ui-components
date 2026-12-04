import type { Key } from '../../core/props.js';
import { clamp } from '../../utils/clamp.js';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import { type ChartAxisScale, isAxisRange } from './numeric-axis.js';

/** The deepest zoom, as a fraction of the axis's home span, before the floating point runs out. */
const deepest = 1e-6;

const identity = (value: number) => value;

/**
 * Scales `domain` by `factor` around `anchor`, which keeps its position on the axis. Zooming out
 * stops at the home domain, or at the current one where a host has set it wider.
 */
export function zoomAxisDomain(options: {
  domain: ScaleInterval;
  home: ScaleInterval;
  kind: ChartAxisScale;
  factor: number;
  anchor: number;
}): ScaleInterval {
  const { domain, home, kind, factor } = options;
  const toAxis = kind === 'log' ? Math.log10 : identity;
  const fromAxis = kind === 'log' ? (value: number) => 10 ** value : identity;
  const bounds: ScaleInterval = [Math.min(home[0], domain[0]), Math.max(home[1], domain[1])];
  const floor = toAxis(bounds[0]);
  const ceiling = toAxis(bounds[1]);
  const low = toAxis(domain[0]);
  const high = toAxis(domain[1]);
  const span = (high - low) * factor;
  if (span >= ceiling - floor) return bounds;
  if (!(span > (ceiling - floor) * deepest)) return domain;
  const at = clamp(toAxis(options.anchor), low, high);
  const start = clamp(at - ((at - low) * span) / (high - low), floor, ceiling - span);
  const next: ScaleInterval = [fromAxis(start), fromAxis(start + span)];
  return isAxisRange(next, kind) ? next : domain;
}

/** The axis a Ctrl+wheel at `x` reaches, counting equal gutters left of the plot, if any. */
export function findGutterAxis(
  x: number,
  { plotLeft, count }: { plotLeft: number; count: number },
) {
  if (x >= plotLeft || count < 1) return undefined;
  return clamp(Math.floor((Math.max(0, x) * count) / plotLeft), 0, count - 1);
}

/** Sets or clears one axis's range in a copy of the host's ranges. */
export function replaceAxisRange(
  ranges: ReadonlyMap<Key, ScaleInterval>,
  axis: { id: Key; home: ScaleInterval },
  range: ScaleInterval,
) {
  const next = new Map(ranges);
  if (range[0] === axis.home[0] && range[1] === axis.home[1]) next.delete(axis.id);
  else next.set(axis.id, range);
  return next;
}

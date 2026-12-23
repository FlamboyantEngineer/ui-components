import { clamp } from '../../utils/clamp.js';
import type { ScaleInterval } from '../../utils/linear-scale.js';
import { type ChartAxisScale, isAxisRange } from './numeric-axis.js';

/** The deepest zoom, as a fraction of the axis's home span, before the floating point runs out. */
const deepest = 1e-6;

const identity = (value: number) => value;

/**
 * Scales `domain` by `factor` around `anchor`, which keeps its position on the axis. Zooming out
 * stops at the home domain, or at the current one where a host has set it wider. Only zooming in
 * meets the deepest zoom: data that grew can leave the view narrower than that.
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
  if (span < high - low && !(span > (ceiling - floor) * deepest)) return domain;
  const at = clamp(toAxis(options.anchor), low, high);
  const start = clamp(at - ((at - low) * span) / (high - low), floor, ceiling - span);
  const next: ScaleInterval = [fromAxis(start), fromAxis(start + span)];
  return isAxisRange(next, kind) ? next : domain;
}

/** How far, in pixels, a dragged axis's zero reaches for a target height. */
const zeroSnapDistance = 8;

/**
 * Slides `domain` along its axis, drawn from `range[0]` (bottom) to `range[1]` (top), by `pixels`
 * of pointer travel downward: the value under the pointer stays under it. The span is kept, in the
 * axis's displayed scale, and the view may leave the home domain.
 */
export function offsetAxisDomain(options: {
  domain: ScaleInterval;
  kind: ChartAxisScale;
  range: ScaleInterval;
  pixels: number;
}): ScaleInterval {
  const { domain, kind, range, pixels } = options;
  const toAxis = kind === 'log' ? Math.log10 : identity;
  const fromAxis = kind === 'log' ? (value: number) => 10 ** value : identity;
  const low = toAxis(domain[0]);
  const high = toAxis(domain[1]);
  const shift = (pixels * (high - low)) / Math.max(1, range[0] - range[1]);
  const next: ScaleInterval = [fromAxis(low + shift), fromAxis(high + shift)];
  return isAxisRange(next, kind) ? next : domain;
}

/** A dragged axis's domain after snapping. */
interface SnappedDomain {
  domain: ScaleInterval;
  /** The target height zero landed on, if it snapped. */
  guide?: number;
}

/**
 * Moves a linear `domain`, keeping its span, so its zero lands on the nearest of `targets` (heights
 * in the axis's pixels) within `zeroSnapDistance`. `guide` is the height it landed on, if any.
 */
export function snapAxisZero(options: {
  domain: ScaleInterval;
  kind: ChartAxisScale;
  range: ScaleInterval;
  targets: readonly number[];
}): SnappedDomain {
  const { domain, kind, range, targets } = options;
  const span = domain[1] - domain[0];
  if (kind !== 'linear' || !(span > 0)) return { domain };
  const height = range[0] - range[1];
  const zero = range[0] + (domain[0] / span) * height;
  let guide: number | undefined;
  for (const target of targets) {
    const distance = Math.abs(target - zero);
    if (distance <= zeroSnapDistance && (guide === undefined || distance < Math.abs(guide - zero)))
      guide = target;
  }
  return guide === undefined ? { domain } : { domain: placeZeroAt(span, range, guide), guide };
}

/** The domain of `span` whose zero is drawn at `pixel` on an axis drawn over `range`. */
export function placeZeroAt(span: number, range: ScaleInterval, pixel: number): ScaleInterval {
  const low = (-(range[0] - pixel) / (range[0] - range[1])) * span;
  return [low, low + span];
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
  ranges: ReadonlyMap<string, ScaleInterval>,
  axis: { key: string; home: ScaleInterval },
  range: ScaleInterval,
) {
  const next = new Map(ranges);
  if (range[0] === axis.home[0] && range[1] === axis.home[1]) next.delete(axis.key);
  else next.set(axis.key, range);
  return next;
}

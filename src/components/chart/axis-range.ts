// The Set range dialog's model: the bounds it fills in and the range it applies
// (specs/CHART.md, UIC-CHART-15.11).

import type { ScaleInterval } from '../../utils/linear-scale.js';
import type { ChartAxisScale } from './numeric-axis.js';

/** The most decimals a bound is filled in with. */
const mostPlaces = 20;

/**
 * A bound of the visible range as the dialog fills it in: at least four significant digits, and
 * one decimal more than a fifth of the range takes, so the bounds of a narrow range differ.
 */
export function fillBound(value: number, span: number): number {
  if (!Number.isFinite(value)) return value;
  const magnitude = value === 0 ? 0 : Math.ceil(Math.log10(Math.abs(value)));
  const step = span > 0 ? Math.max(0, -Math.floor(Math.log10(span / 5))) + 1 : 0;
  const places = Math.min(mostPlaces, Math.max(0, 4 - magnitude, step));
  return Number(value.toFixed(places));
}

/** Both bounds of `shown` as the dialog fills them in. */
export function fillRange(shown: ScaleInterval): [number, number] {
  const span = shown[1] - shown[0];
  return [fillBound(shown[0], span), fillBound(shown[1], span)];
}

/**
 * The range the typed bounds apply: a bound still as the dialog filled it in applies the axis's
 * unrounded bound; a missing bound applies nothing.
 */
export function readRange(
  typed: readonly [number | null, number | null],
  filled: ScaleInterval,
  shown: ScaleInterval,
): ScaleInterval | undefined {
  const [low, high] = typed.map((value, index) => (value === filled[index] ? shown[index] : value));
  if (low === null || high === null || low === undefined || high === undefined) return undefined;
  return [low, high];
}

/** Why a typed range cannot apply, if it cannot. */
type RangeProblem = 'missing' | 'order' | 'log';

export function findRangeProblem(
  range: ScaleInterval | undefined,
  kind: ChartAxisScale,
): RangeProblem | undefined {
  if (!range || !range.every(Number.isFinite)) return 'missing';
  if (range[0] >= range[1]) return 'order';
  if (kind === 'log' && range[0] <= 0) return 'log';
  return undefined;
}

import { clamp } from '../../utils/clamp.js';
import { requireDefined } from '../../utils/require-defined.js';
import { add, length, normalize, subtract } from './edge-anchors.js';
import type { DiagramPoint, DiagramRoute } from './edge-route.js';

// Draws the points of a route: its path data, its arrowhead and the place of its label.

const arrowLength = 8;
const arrowHalfWidth = 4;
/** How much of a route at either end keeps clear of its label. */
const labelMargin = 0.15;

function round(value: number): number {
  return Math.round(value * 100) / 100;
}

function formatPoint(point: DiagramPoint): string {
  return `${round(point.x)} ${round(point.y)}`;
}

function formatArrow(tip: DiagramPoint, direction: DiagramPoint): string {
  const unit = normalize(direction);
  const base = add(tip, unit, -arrowLength);
  const side = { x: -unit.y, y: unit.x };
  return `M ${formatPoint(tip)} L ${formatPoint(add(base, side, arrowHalfWidth))} L ${formatPoint(add(base, side, -arrowHalfWidth))} Z`;
}

/** The point of a cubic curve at `t`, from 0 (its start) to 1. */
function pointOnCurve([a, b, c, d]: CurvePoints, t: number): DiagramPoint {
  const rest = 1 - t;
  const weights = [rest ** 3, 3 * rest ** 2 * t, 3 * rest * t ** 2, t ** 3] as const;
  const at = (axis: 'x' | 'y') =>
    a[axis] * weights[0] + b[axis] * weights[1] + c[axis] * weights[2] + d[axis] * weights[3];
  return { x: at('x'), y: at('y') };
}

/** The curve's start, its two controls and its end. */
type CurvePoints = [DiagramPoint, DiagramPoint, DiagramPoint, DiagramPoint];

/** A curve with its label at the middle, or `along` pixels past it, found on short chords of it. */
export function drawCurve(points: CurvePoints, along = 0): DiagramRoute {
  const [from, first, second, to] = points;
  const chords = Array.from({ length: 33 }, (_, index) => pointOnCurve(points, index / 32));
  return {
    path: `M ${formatPoint(from)} C ${formatPoint(first)} ${formatPoint(second)} ${formatPoint(to)}`,
    arrow: formatArrow(to, subtract(to, second)),
    label: along === 0 ? pointOnCurve(points, 0.5) : findPolylineMiddle(chords, along),
  };
}

/** Drops repeated points and points in the middle of a straight run. */
function simplifyPolyline(points: readonly DiagramPoint[]): DiagramPoint[] {
  const distinct = points.filter(
    (point, index) =>
      index === 0 || length(subtract(point, requireDefined(points[index - 1]))) > 1e-6,
  );
  return distinct.filter((point, index) => {
    const before = distinct[index - 1];
    const after = distinct[index + 1];
    if (!before || !after) return true;
    const inbound = subtract(point, before);
    const outbound = subtract(after, point);
    const cross = inbound.x * outbound.y - inbound.y * outbound.x;
    const dot = inbound.x * outbound.x + inbound.y * outbound.y;
    return Math.abs(cross) > 1e-6 || dot < 0;
  });
}

/** The point halfway along a polyline, or `along` pixels past it. */
function findPolylineMiddle(points: readonly DiagramPoint[], along: number): DiagramPoint {
  const segments = points
    .slice(1)
    .map((point, index) => [requireDefined(points[index]), point] as const);
  const total = segments.reduce((sum, [a, b]) => sum + length(subtract(b, a)), 0);
  let remaining = clamp(total / 2 + along, total * labelMargin, total * (1 - labelMargin));
  for (const [a, b] of segments) {
    const size = length(subtract(b, a));
    if (remaining <= size && size > 0) return add(a, subtract(b, a), remaining / size);
    remaining -= size;
  }
  return points[0] ?? { x: 0, y: 0 };
}

/** The path through a polyline's corner, rounded by `radius` or as much as its shorter run allows. */
function formatCorner(points: readonly DiagramPoint[], index: number, radius: number): string {
  const corner = requireDefined(points[index]);
  const before = points[index - 1];
  const after = points[index + 1];
  if (radius === 0 || !before || !after) return `L ${formatPoint(corner)}`;
  const [back, on] = [subtract(before, corner), subtract(after, corner)];
  const size = Math.min(radius, length(back) / 2, length(on) / 2);
  const enter = add(corner, normalize(back), size);
  const leave = add(corner, normalize(on), size);
  return `L ${formatPoint(enter)} Q ${formatPoint(corner)} ${formatPoint(leave)}`;
}

/** How a polyline is drawn: its label's distance past the middle, and its corners' radius. */
interface PolylineStyle {
  along?: number;
  radius?: number;
}

export function drawPolyline(
  points: readonly DiagramPoint[],
  { along = 0, radius = 0 }: PolylineStyle = {},
): DiagramRoute {
  const simple = simplifyPolyline(points);
  const first = requireDefined(simple[0]);
  const last = requireDefined(simple.at(-1));
  const corners = simple.slice(1).map((_, index) => formatCorner(simple, index + 1, radius));
  return {
    path: [`M ${formatPoint(first)}`, ...corners].join(' '),
    arrow: formatArrow(last, subtract(last, simple.at(-2) ?? first)),
    label: findPolylineMiddle(simple, along),
  };
}

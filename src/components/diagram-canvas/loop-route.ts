import { add, type Anchor, length, normals, resolvePortPoint, subtract } from './edge-anchors.js';
import type { DiagramEdgeEnd, DiagramPoint, DiagramRect, DiagramRoute } from './edge-route.js';
import { drawCurve, drawPolyline } from './route-path.js';

const loopHeight = 48;
/** How far a loop between two ports keeps from its box. */
const loopGap = 20;

/**
 * A loop around `middle` on a side of a box: a curve that leaves and reaches the side `spread`
 * before and after it. Further loops reach higher and wider by their offset, from the same points.
 */
function drawTeardrop(
  { point: middle, normal }: LoopEnd,
  { spread, width, height }: { spread: number; width: number; height: number },
): DiagramRoute {
  const along = { x: -normal.y, y: normal.x };
  const top = add(middle, normal, height);
  return drawCurve([
    add(middle, along, -spread),
    add(top, along, -width),
    add(top, along, width),
    add(middle, along, spread),
  ]);
}

type LoopEnd = Anchor & { normal: DiagramPoint };

/** The end at its port, or on the top side, clear of a port of the other end there. */
function resolveLoopEnd({ rect, port }: DiagramEdgeEnd, other: DiagramEdgeEnd): LoopEnd {
  const free = other.port?.side === 'top' ? (other.port.position <= 0.5 ? 0.75 : 0.25) : 0.5;
  const { side, position } = port ?? { side: 'top', position: free };
  return { point: resolvePortPoint(rect, { side, position }), normal: normals[side] };
}

/** The corners of a loop between two sides, `reach` outside the box all the way. */
function findLoopCorners(rect: DiagramRect, [from, to]: [LoopEnd, LoopEnd], reach: number) {
  const start = add(from.point, from.normal, reach);
  const end = add(to.point, to.normal, reach);
  const isAcross = from.normal.y === 0;
  const isAcrossAtEnd = to.normal.y === 0;
  if (isAcross !== isAcrossAtEnd) {
    return [start, isAcross ? { x: start.x, y: end.y } : { x: end.x, y: start.y }, end];
  }
  if (from.normal.x === to.normal.x && from.normal.y === to.normal.y) return [start, end];
  // Opposite sides: over the top, or past the right side.
  const top = rect.y - reach;
  const right = rect.x + rect.width + reach;
  return isAcross
    ? [start, { x: start.x, y: top }, { x: end.x, y: top }, end]
    : [start, { x: right, y: start.y }, { x: right, y: end.y }, end];
}

/**
 * An edge whose ends are the same box, which always runs outside it: a loop over its top, or, with a
 * port, around the box from one end's side to the other's, where an end without a port uses the top.
 * Both ends on one port loop out of it. Each further loop reaches further by its offset.
 */
export function routeLoop(
  source: DiagramEdgeEnd,
  target: DiagramEdgeEnd,
  { offset, isAngular }: { offset: number; isAngular: boolean },
): DiagramRoute {
  const { rect } = source;
  const grow = Math.abs(offset);
  const height = loopHeight + grow;
  if (!source.port && !target.port) {
    const spread = Math.min(rect.width / 4, 16);
    const width = spread * 2.5 + grow / 2;
    return drawTeardrop(resolveLoopEnd(source, target), { spread, width, height });
  }
  const ends: [LoopEnd, LoopEnd] = [resolveLoopEnd(source, target), resolveLoopEnd(target, source)];
  const [from, to] = ends;
  if (length(subtract(to.point, from.point)) < 1e-6) {
    return drawTeardrop(from, { spread: 0, width: 40 + grow / 2, height });
  }
  const corners = findLoopCorners(rect, ends, loopGap + grow);
  return drawPolyline([from.point, ...corners, to.point], { radius: isAngular ? 0 : loopGap });
}

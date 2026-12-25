import type {
  CanvasPoint as DiagramPoint,
  CanvasRect as DiagramRect,
} from '../../utils/canvas-viewport.js';
import { isShallowEqual } from '../../utils/is-shallow-equal.js';
import {
  add,
  type Anchor,
  findRightHand,
  length,
  normalize,
  normals,
  resolveSideAnchors,
  resolveStraightAnchors,
  subtract,
} from './edge-anchors.js';
import { routeLoop } from './loop-route.js';
import { findOrthogonalCorners } from './orthogonal-route.js';
import { drawCurve, drawPolyline } from './route-path.js';

export { resolvePortPoint } from './edge-anchors.js';
/** How an edge runs between its ends: a straight line, horizontal and vertical runs, or a curve. */
export type DiagramEdgeRouting = 'straight' | 'orthogonal' | 'bezier';

/** The side of a node a port sits on. */
export type DiagramPortSide = 'top' | 'right' | 'bottom' | 'left';

export type {
  CanvasPoint as DiagramPoint,
  CanvasRect as DiagramRect,
} from '../../utils/canvas-viewport.js';

/** One end of an edge: the box it leaves or reaches, and the port it uses on that box, if any. */
export interface DiagramEdgeEnd {
  rect: DiagramRect;
  /** The port's side and its place along the side, from `0` (top or left) to `1`. */
  port?: { side: DiagramPortSide; position: number } | undefined;
}

export interface DiagramRouteOptions {
  source: DiagramEdgeEnd;
  target: DiagramEdgeEnd;
  /** Defaults to `bezier`. */
  routing?: DiagramEdgeRouting | undefined;
  /**
   * Shifts the ends without a port sideways, to the right of the direction of travel, in pixels,
   * so edges between the same two nodes stay apart.
   */
  offset?: number | undefined;
}

/** An edge's geometry, ready for SVG. */
export interface DiagramRoute {
  /** The path data of the edge. */
  path: string;
  /** The path data of a closed arrowhead whose tip is the target end. */
  arrow: string;
  /** Where the edge's label goes: the middle of the path. */
  label: DiagramPoint;
}

/**
 * How far past the middle of its route a parallel edge's label stands. Where the edge runs more
 * down than across, labels side by side would cover each other, so each moves along its route,
 * whose direction at the middle is `slope`, until it is its offset higher or lower.
 */
function findLabelShift(
  [from, to]: [Anchor, Anchor],
  offset: number,
  slope: DiagramPoint = subtract(to.point, from.point),
): number {
  const { x, y } = subtract(to.point, from.point);
  if (Math.abs(y) <= Math.abs(x)) return 0;
  return offset * Math.min(3, length(slope) / Math.abs(slope.y));
}

/**
 * A curve out of each side. A parallel edge whose ends could not slide its whole offset, such as
 * port ends, which never move, bends through a middle point moved to the right of travel by the
 * rest, in two curves that still leave and reach each end along its side.
 */
function routeBezier(anchors: [Anchor, Anchor], offset: number): DiagramRoute {
  const [from, to] = anchors;
  const reach = Math.max(24, length(subtract(to.point, from.point)) * 0.4);
  const fromNormal = from.normal ?? normalize(subtract(to.point, from.point));
  const toNormal = to.normal ?? normalize(subtract(from.point, to.point));
  const fromControl = add(from.point, fromNormal, reach);
  const toControl = add(to.point, toNormal, reach);
  const spare = offset - ((from.slide ?? 0) + (to.slide ?? 0)) / 2;
  if (Math.abs(spare) < 0.01) {
    const slope = subtract(add(toControl, to.point), add(from.point, fromControl));
    return drawCurve(
      [from.point, fromControl, toControl, to.point],
      findLabelShift(anchors, offset, slope),
    );
  }
  const direction = normalize(subtract(to.point, from.point));
  const middle = add(
    add(from.point, subtract(to.point, from.point), 0.5),
    findRightHand(from.point, to.point),
    spare,
  );
  const half = reach / 2;
  const first = drawCurve([from.point, fromControl, add(middle, direction, -half), middle]);
  const second = drawCurve([middle, add(middle, direction, half), toControl, to.point]);
  return {
    path: `${first.path} ${second.path.replace(/^M \S+ \S+ /, '')}`,
    arrow: second.arrow,
    label: add(middle, direction, findLabelShift(anchors, offset)),
  };
}

/**
 * A straight line. Between two ports, parallel edges share the only straight line there is, so
 * each keeps its label apart instead, moved to the right of travel by its offset.
 */
function routeStraight(options: DiagramRouteOptions): DiagramRoute {
  const anchors = resolveStraightAnchors(options);
  const [from, to] = anchors;
  const along = findLabelShift(anchors, options.offset ?? 0);
  const route = drawPolyline([from.point, to.point], { along });
  if (!options.source.port || !options.target.port || !options.offset) return route;
  const shift = findRightHand(from.point, to.point);
  return { ...route, label: add(route.label, shift, options.offset) };
}

/**
 * The SVG geometry of an edge between two boxes: its path, an arrowhead at the target and the
 * middle of the path for its label. Ends with a port start at the port and leave along its side;
 * ends without one use the side that faces the other end (or, for a straight edge, the point where
 * the line between the centres crosses the box). An edge from a box to itself loops outside it: over
 * its top, or between its ports.
 */
export function routeDiagramEdge(options: DiagramRouteOptions): DiagramRoute {
  const { source, target, routing = 'bezier', offset = 0 } = options;
  if (isShallowEqual(source.rect, target.rect)) {
    return routeLoop(source, target, { offset, isAngular: routing === 'orthogonal' });
  }
  if (routing === 'straight') return routeStraight(options);
  const anchors = resolveSideAnchors(options);
  if (routing === 'bezier') return routeBezier(anchors, offset);
  const [from, to] = anchors;
  const corners = [
    from.point,
    ...findOrthogonalCorners(
      { point: from.point, normal: from.normal ?? normals.right },
      { point: to.point, normal: to.normal ?? normals.left },
      { boxes: [source.rect, target.rect], shift: offset },
    ),
    to.point,
  ];
  return drawPolyline(corners, {
    along: findLabelShift(anchors, offset, normals.bottom),
  });
}

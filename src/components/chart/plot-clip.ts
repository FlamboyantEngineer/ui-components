// Cutting a trace to its plot before it becomes path data (specs/CHART.md). Zoomed in, a trace's
// neighbors outside the view lie millions of pixels away, and a dashed line that long costs the
// browser seconds a frame.

import type { LinearScale } from '../../utils/linear-scale.js';

interface PlotPosition {
  x: number;
  y: number;
}

interface ClipBox {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** Room around the plot, in pixels, that keeps a cut end and its join out of sight. */
const clipMargin = 32;

/** The box a trace is cut to: the plot of two axes and a margin around it. */
export function getClipBox(x: LinearScale, y: LinearScale): ClipBox {
  return {
    left: Math.min(...x.range) - clipMargin,
    right: Math.max(...x.range) + clipMargin,
    top: Math.min(...y.range) - clipMargin,
    bottom: Math.max(...y.range) + clipMargin,
  };
}

function isInside({ x, y }: PlotPosition, box: ClipBox): boolean {
  return x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
}

/** The point a fraction of the way from `a` to `b`. */
function between(a: PlotPosition, b: PlotPosition, fraction: number): PlotPosition {
  return { x: a.x + fraction * (b.x - a.x), y: a.y + fraction * (b.y - a.y) };
}

/** The part of a segment inside the box, as fractions of its length, or null (Liang-Barsky). */
function clipSegment(a: PlotPosition, b: PlotPosition, box: ClipBox) {
  let from = 0;
  let to = 1;
  for (const [start, travel, low, high] of [
    [a.x, b.x - a.x, box.left, box.right],
    [a.y, b.y - a.y, box.top, box.bottom],
  ] as const) {
    if (travel === 0) {
      if (start < low || start > high) return null;
      continue;
    }
    const ends = [(low - start) / travel, (high - start) / travel];
    from = Math.max(from, Math.min(...ends));
    to = Math.min(to, Math.max(...ends));
  }
  return from <= to ? { from, to } : null;
}

/** The pieces of a line inside the box, each cut where it crosses an edge. */
export function clipLine(points: readonly PlotPosition[], box: ClipBox): PlotPosition[][] {
  if (points.every((point) => isInside(point, box))) return points.length > 0 ? [[...points]] : [];
  const pieces: PlotPosition[][] = [];
  let piece: PlotPosition[] = [];
  points.forEach((b, index) => {
    const a = points[index - 1];
    const part = a && clipSegment(a, b, box);
    if (!a || !part) return;
    if (part.from > 0 || piece.length === 0) {
      piece = [part.from > 0 ? between(a, b, part.from) : a];
      pieces.push(piece);
    }
    piece.push(part.to < 1 ? between(a, b, part.to) : b);
  });
  return pieces;
}

/** A closed outline cut to the box, edge by edge (Sutherland-Hodgman). */
export function clipOutline(points: readonly PlotPosition[], box: ClipBox): PlotPosition[] {
  if (points.every((point) => isInside(point, box))) return [...points];
  const edges = [
    ['x', box.left, 1],
    ['x', box.right, -1],
    ['y', box.top, 1],
    ['y', box.bottom, -1],
  ] as const;
  return edges.reduce<PlotPosition[]>(
    (outline, [along, edge, side]) =>
      outline.flatMap((point, index) => {
        const previous = outline.at(index - 1) ?? point;
        const isKept = (point[along] - edge) * side >= 0;
        const wasKept = (previous[along] - edge) * side >= 0;
        const crossing =
          isKept === wasKept
            ? []
            : [
                between(
                  previous,
                  point,
                  (edge - previous[along]) / (point[along] - previous[along]),
                ),
              ];
        return isKept ? [...crossing, point] : crossing;
      }),
    [...points],
  );
}

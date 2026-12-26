import { describe, expect, it } from 'vitest';
import {
  type DiagramEdgeEnd,
  type DiagramPortSide,
  type DiagramRect,
  resolvePortPoint,
  routeDiagramEdge,
} from './edge-route.js';

const left = { x: 0, y: 0, width: 100, height: 40 };
const right = { x: 200, y: 0, width: 100, height: 40 };
const below = { x: 0, y: 200, width: 100, height: 40 };

const end = (rect: DiagramRect, side: DiagramPortSide): DiagramEdgeEnd => ({
  rect,
  port: { side, position: 0.5 },
});

const pointsOf = (path: string) =>
  [...path.matchAll(/[ML] (-?[\d.]+) (-?[\d.]+)/g)].map(([, x, y]) => ({
    x: Number(x),
    y: Number(y),
  }));

const runsInside = (a: { x: number; y: number }, b: { x: number; y: number }, rect: DiagramRect) =>
  Math.min(a.x, b.x) < rect.x + rect.width &&
  Math.max(a.x, b.x) > rect.x &&
  Math.min(a.y, b.y) < rect.y + rect.height &&
  Math.max(a.y, b.y) > rect.y;

const offsets = (count: number) =>
  Array.from({ length: count }, (_, index) => (index - (count - 1) / 2) * 24);

const ends = (path: string) => {
  const numbers = [...path.matchAll(/-?[\d.]+/g)].map(Number);
  return { start: numbers.slice(0, 2), end: numbers.slice(-2) };
};

function expectDetour(
  source: DiagramEdgeEnd,
  target: DiagramEdgeEnd,
  targetSide = target.port?.side,
) {
  const route = routeDiagramEdge({ source, target, routing: 'orthogonal' });
  const points = pointsOf(route.path);
  for (const [index, point] of points.slice(1).entries()) {
    const before = points[index] ?? point;
    expect(before.x === point.x || before.y === point.y).toBe(true);
    expect(runsInside(before, point, source.rect)).toBe(false);
    expect(runsInside(before, point, target.rect)).toBe(false);
  }
  const [first, second] = points;
  const [last, beforeLast] = [points.at(-1), points.at(-2)];
  const normal = { top: [0, -1], right: [1, 0], bottom: [0, 1], left: [-1, 0] } as const;
  const [sx, sy] = normal[source.port?.side ?? 'right'];
  const [tx, ty] = normal[targetSide ?? 'left'];
  expect(Math.sign((second?.x ?? 0) - (first?.x ?? 0))).toBe(sx);
  expect(Math.sign((second?.y ?? 0) - (first?.y ?? 0))).toBe(sy);
  expect(Math.sign((beforeLast?.x ?? 0) - (last?.x ?? 0))).toBe(tx);
  expect(Math.sign((beforeLast?.y ?? 0) - (last?.y ?? 0))).toBe(ty);
  return route;
}

describe('routeDiagramEdge', () => {
  it('UIC-DIAGRAM-CANVAS-2.1 draws a straight edge between the box boundaries', () => {
    const route = routeDiagramEdge({
      source: { rect: left },
      target: { rect: right },
      routing: 'straight',
    });
    expect(route.path).toBe('M 100 20 L 200 20');
    expect(route.label).toEqual({ x: 150, y: 20 });
    expect(route.arrow).toBe('M 200 20 L 192 24 L 192 16 Z');
  });

  it('UIC-DIAGRAM-CANVAS-2.1 leaves a straight edge from a diagonal boundary point', () => {
    const route = routeDiagramEdge({
      source: { rect: { x: 0, y: 0, width: 40, height: 40 } },
      target: { rect: { x: 100, y: 100, width: 40, height: 40 } },
      routing: 'straight',
    });
    expect(route.path).toBe('M 40 40 L 100 100');
  });

  it('UIC-DIAGRAM-CANVAS-2.1 draws a bezier edge from the facing sides', () => {
    const route = routeDiagramEdge({ source: { rect: left }, target: { rect: right } });
    expect(route.path).toBe('M 100 20 C 140 20 160 20 200 20');
    expect(route.label).toEqual({ x: 150, y: 20 });
    expect(routeDiagramEdge({ source: { rect: left }, target: { rect: below } }).path).toBe(
      'M 50 40 C 50 104 50 136 50 200',
    );
  });

  it('UIC-DIAGRAM-CANVAS-2.1 draws an orthogonal edge with a mid run between horizontal sides', () => {
    const lower = { x: 200, y: 60, width: 100, height: 40 };
    const route = routeDiagramEdge({
      source: { rect: left },
      target: { rect: lower },
      routing: 'orthogonal',
    });
    expect(route.path).toBe('M 100 20 L 150 20 L 150 80 L 200 80');
    expect(route.label).toEqual({ x: 150, y: 50 });
    expect(route.arrow).toBe('M 200 80 L 192 84 L 192 76 Z');
  });

  it('UIC-DIAGRAM-CANVAS-2.1 routes orthogonal edges between vertical sides and around', () => {
    const vertical = routeDiagramEdge({
      source: { rect: left },
      target: { rect: { x: 60, y: 200, width: 100, height: 40 } },
      routing: 'orthogonal',
    });
    expect(vertical.path).toBe('M 50 40 L 50 120 L 110 120 L 110 200');
    const around = routeDiagramEdge({
      source: { rect: left, port: { side: 'right', position: 0.5 } },
      target: { rect: { ...right, y: 100 }, port: { side: 'right', position: 0.5 } },
      routing: 'orthogonal',
    });
    expect(around.path).toBe('M 100 20 L 120 20 L 120 70 L 320 70 L 320 120 L 300 120');
  });

  describe('UIC-DIAGRAM-CANVAS-2.1 orthogonal detours', () => {
    const a = { x: 0, y: 0, width: 100, height: 50 };
    const b = { x: 200, y: 0, width: 100, height: 50 };

    it('goes around the target for aligned ports on the same side', () => {
      const route = expectDetour(end(a, 'right'), end(b, 'right'));
      expect(route.path).toBe('M 100 25 L 120 25 L 120 -20 L 320 -20 L 320 25 L 300 25');
      expect(route.arrow).toBe('M 300 25 L 308 21 L 308 29 Z');
      expect(route.label).toEqual({ x: 220, y: -20 });
    });

    it('clears the boxes for offset, reversed and vertical placements', () => {
      expectDetour(end(a, 'right'), end({ ...b, y: 30 }, 'right'));
      expectDetour(end(b, 'left'), end(a, 'left'));
      expectDetour(end(b, 'right'), end(a, 'right'));
      expectDetour(end(a, 'left'), end({ ...b, y: -20 }, 'left'));
      const top = { x: 0, y: 0, width: 50, height: 100 };
      const bottom = { x: 0, y: 200, width: 50, height: 100 };
      expect(expectDetour(end(top, 'bottom'), end(bottom, 'bottom')).path).toBe(
        'M 25 100 L 25 120 L -20 120 L -20 320 L 25 320 L 25 300',
      );
      expectDetour(end(bottom, 'top'), end({ ...top, x: 30 }, 'top'));
      expectDetour(end(top, 'top'), end(bottom, 'bottom'));
    });

    it('takes a lane outside overlapping boxes and reaches zero-size preview ends', () => {
      const route = routeDiagramEdge({
        source: end(a, 'right'),
        target: end({ x: 60, y: 10, width: 100, height: 50 }, 'left'),
        routing: 'orthogonal',
      });
      const lanes = pointsOf(route.path).slice(2, -2);
      expect(lanes.every((point) => point.y <= -20 || point.y >= 80)).toBe(true);
      const preview = { rect: { x: -80, y: 25, width: 0, height: 0 } };
      expect(expectDetour(end(a, 'right'), preview, 'right').path).toBe(
        'M 100 25 L 120 25 L 120 -20 L -60 -20 L -60 25 L -80 25',
      );
    });
  });

  it('UIC-DIAGRAM-CANVAS-2.1 turns one corner between a horizontal and a vertical side', () => {
    const route = routeDiagramEdge({
      source: { rect: left, port: { side: 'right', position: 0.5 } },
      target: {
        rect: { x: 200, y: 200, width: 100, height: 40 },
        port: { side: 'top', position: 0.5 },
      },
      routing: 'orthogonal',
    });
    expect(route.path).toBe('M 100 20 L 250 20 L 250 200');
    expect(route.arrow).toBe('M 250 200 L 246 192 L 254 192 Z');
  });

  it('UIC-DIAGRAM-CANVAS-2.1 UIC-DIAGRAM-CANVAS-2.3 goes around the boxes between crossing sides, each parallel its own way', () => {
    const box = { x: 0, y: 0, width: 160, height: 48 };
    for (const x of [-300, -120, 80, 300]) {
      for (const y of [-200, -122, 122, 200]) {
        const rect = { ...box, x, y };
        for (const side of ['left', 'right'] as const) {
          for (const crossing of ['top', 'bottom'] as const) {
            const [source, target] = [end(box, side), end(rect, crossing)];
            const routing = 'orthogonal';
            const paths = [0, 12, -12].map(
              (offset) => routeDiagramEdge({ source, target, routing, offset }).path,
            );
            const back = routeDiagramEdge({ source: target, target: source, routing, offset: 12 });
            for (const path of [...paths, back.path]) {
              const points = pointsOf(path);
              for (const [index, point] of points.slice(1).entries()) {
                const before = points[index] ?? point;
                expect(runsInside(before, point, box) || runsInside(before, point, rect)).toBe(
                  false,
                );
              }
            }
            const reversed = JSON.stringify(pointsOf(back.path).reverse());
            expect(new Set(paths).size).toBe(3);
            expect(reversed).not.toBe(JSON.stringify(pointsOf(paths[1] ?? '')));
          }
        }
      }
    }
  });

  it('UIC-DIAGRAM-CANVAS-2.2 starts and ends at ports and leaves along their side', () => {
    expect(resolvePortPoint(left, { side: 'top', position: 0.25 })).toEqual({ x: 25, y: 0 });
    expect(resolvePortPoint(left, { side: 'bottom', position: 0.5 })).toEqual({ x: 50, y: 40 });
    expect(resolvePortPoint(left, { side: 'left', position: 0.5 })).toEqual({ x: 0, y: 20 });
    expect(resolvePortPoint(left, { side: 'right', position: 1 })).toEqual({ x: 100, y: 40 });
    const route = routeDiagramEdge({
      source: { rect: left, port: { side: 'bottom', position: 0.5 } },
      target: { rect: right, port: { side: 'top', position: 0.5 } },
    });
    expect(route.path).toBe('M 50 40 C 50 121.58 250 -81.58 250 0');
  });

  it('UIC-DIAGRAM-CANVAS-2.3 shifts the ends of parallel edges to the right of travel', () => {
    const forward = routeDiagramEdge({
      source: { rect: left },
      target: { rect: right },
      offset: 6,
    });
    const back = routeDiagramEdge({ source: { rect: right }, target: { rect: left }, offset: 6 });
    expect(forward.path).toBe('M 100 26 C 140 26 160 26 200 26');
    expect(back.path).toBe('M 200 14 C 160 14 140 14 100 14');
    const straight = routeDiagramEdge({
      source: { rect: left },
      target: { rect: right },
      routing: 'straight',
      offset: 6,
    });
    expect(straight.path).toBe('M 100 26 L 200 26');
  });

  describe('UIC-DIAGRAM-CANVAS-2.3 parallel edges', () => {
    const a = { x: 0, y: 0, width: 100, height: 48 };
    const b = { x: 300, y: 0, width: 100, height: 48 };
    const routings = ['bezier', 'orthogonal'] as const;

    it.each(routings)('keeps %s ends on their boxes and apart, however many', (routing) => {
      for (const count of [2, 4, 12]) {
        for (const rect of [b, { x: 300, y: 0, width: 10, height: 10 }]) {
          const routes = offsets(count).map((offset) =>
            routeDiagramEdge({ source: { rect: a }, target: { rect }, routing, offset }),
          );
          for (const route of routes) {
            const { start, end } = ends(route.path);
            expect(start[0]).toBe(100);
            expect(start[1]).toBeGreaterThan(0);
            expect(start[1]).toBeLessThan(48);
            expect(end[0]).toBe(300);
            expect(end[1]).toBeGreaterThanOrEqual(rect.y);
            expect(end[1]).toBeLessThanOrEqual(rect.y + rect.height);
          }
          expect(new Set(routes.map((route) => route.path)).size).toBe(count);
          expect(new Set(routes.map((route) => JSON.stringify(route.label))).size).toBe(count);
        }
      }
    });

    it.each(routings)('keeps %s port ends exact and parts the routes and labels', (routing) => {
      const source = { rect: a, port: { side: 'right', position: 0.5 } } as const;
      const target = { rect: b, port: { side: 'left', position: 0.5 } } as const;
      // Four parallels, the third reversed, as spreadParallelEdges offsets them.
      const routes = [-36, -12, 36].map((offset) =>
        routeDiagramEdge({ source, target, routing, offset }),
      );
      const back = routeDiagramEdge({ source: target, target: source, routing, offset: -12 });
      for (const route of routes) {
        expect(ends(route.path)).toEqual({ start: [100, 24], end: [300, 24] });
        expect(route.arrow.startsWith('M 300 24 L 292')).toBe(true);
      }
      expect(ends(back.path)).toEqual({ start: [300, 24], end: [100, 24] });
      const all = [...routes, back];
      expect(new Set(all.map((route) => route.path)).size).toBe(4);
      expect(new Set(all.map((route) => JSON.stringify(route.label))).size).toBe(4);
    });

    it('parts orthogonal routes between crossing port sides with notches at the corner', () => {
      const source = { rect: a, port: { side: 'right', position: 0.5 } } as const;
      const target = {
        rect: { x: 300, y: 200, width: 100, height: 48 },
        port: { side: 'top', position: 0.5 },
      } as const;
      const [inside, outside] = [-12, 12].map(
        (offset) => routeDiagramEdge({ source, target, routing: 'orthogonal', offset }).path,
      );
      expect(inside).toBe('M 100 24 L 338 24 L 338 36 L 350 36 L 350 200');
      expect(outside).toBe('M 100 24 L 362 24 L 362 36 L 350 36 L 350 200');
    });

    it('keeps the one straight line between two ports and parts the labels', () => {
      const source = { rect: a, port: { side: 'right', position: 0.5 } } as const;
      const target = { rect: b, port: { side: 'left', position: 0.5 } } as const;
      const [first, second] = [-12, 12].map((offset) =>
        routeDiagramEdge({ source, target, routing: 'straight', offset }),
      );
      expect(first?.path).toBe('M 100 24 L 300 24');
      expect(second?.path).toBe(first?.path);
      expect(first?.label).toEqual({ x: 200, y: 12 });
      expect(second?.label).toEqual({ x: 200, y: 36 });
    });

    it.each(['bezier', 'orthogonal', 'straight'] as const)(
      'keeps the labels of a vertical %s pair a line apart along the route',
      (routing) => {
        const lower = { x: 0, y: 160, width: 100, height: 48 };
        const down = routeDiagramEdge({
          source: { rect: a },
          target: { rect: lower },
          routing,
          offset: -12,
        });
        const up = routeDiagramEdge({
          source: { rect: lower },
          target: { rect: a },
          routing,
          offset: -12,
        });
        expect(Math.abs(down.label.y - up.label.y)).toBeGreaterThanOrEqual(23.5);
        for (const { label } of [down, up]) {
          expect(label.y).toBeGreaterThan(48);
          expect(label.y).toBeLessThan(160);
        }
      },
    );

    it('nests further loops from the same points with their own labels', () => {
      const loops = [0, 24, 48].map((offset) =>
        routeDiagramEdge({ source: { rect: a }, target: { rect: { ...a } }, offset }),
      );
      for (const loop of loops) {
        expect(ends(loop.path)).toEqual({ start: [34, 0], end: [66, 0] });
      }
      expect(loops.map((loop) => loop.label.y)).toEqual([-36, -54, -72]);
    });
  });

  it('UIC-DIAGRAM-CANVAS-2.3 loops an edge from a box back to itself over its top', () => {
    const route = routeDiagramEdge({ source: { rect: left }, target: { rect: { ...left } } });
    expect(route.path).toBe('M 34 0 C 10 -48 90 -48 66 0');
    expect(route.label).toEqual({ x: 50, y: -36 });
  });

  describe('UIC-DIAGRAM-CANVAS-2.3 loops with ports', () => {
    const box = { x: 0, y: 0, width: 160, height: 48 };
    const sides = ['top', 'right', 'bottom', 'left'] as const;
    const routings = ['bezier', 'orthogonal', 'straight'] as const;

    it('goes around the box between any two sides, further out for each further loop', () => {
      for (const from of sides) {
        for (const to of sides) {
          if (from === to) continue;
          const [source, target] = [end(box, from), end(box, to)];
          const routes = [0, 24].map((offset) =>
            routeDiagramEdge({ source, target, routing: 'orthogonal', offset }),
          );
          expect(new Set(routes.map((route) => route.path)).size).toBe(2);
          for (const { path } of routes) {
            const points = pointsOf(path);
            expect(points[0]).toEqual(resolvePortPoint(box, { side: from, position: 0.5 }));
            expect(points.at(-1)).toEqual(resolvePortPoint(box, { side: to, position: 0.5 }));
            for (const [index, point] of points.slice(1).entries()) {
              expect(runsInside(points[index] ?? point, point, box)).toBe(false);
            }
          }
        }
      }
    });

    it.each(routings)(
      'loops a %s edge out of one port, or on to the top, outside the box',
      (routing) => {
        const port = end(box, 'right');
        const same = routeDiagramEdge({ source: port, target: port, routing });
        expect(same.path).toBe('M 160 24 C 208 -16 208 64 160 24');
        const toTop = routeDiagramEdge({ source: port, target: { rect: box }, routing });
        expect(ends(toTop.path)).toEqual({ start: [160, 24], end: [80, 0] });
        expect(toTop.label.x > 160 || toTop.label.y < 0).toBe(true);
      },
    );
  });

  it('UIC-DIAGRAM-CANVAS-2.1 reaches a bare point, as a connection preview does', () => {
    const route = routeDiagramEdge({
      source: { rect: left, port: { side: 'right', position: 0.5 } },
      target: { rect: { x: 180, y: 20, width: 0, height: 0 } },
      routing: 'straight',
    });
    expect(route.path).toBe('M 100 20 L 180 20');
  });
});

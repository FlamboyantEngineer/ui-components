import { expect, it } from 'vitest';
import { createLinearScale } from '../../utils/linear-scale.js';
import { clipLine, clipOutline, getClipBox } from './plot-clip.js';

const x = createLinearScale({ domain: [0, 100], range: [0, 100] });
const y = createLinearScale({ domain: [0, 100], range: [100, 0] });
const box = getClipBox(x, y);

it('UIC-CHART-15.1 keeps a line inside the plot as it is', () => {
  const line = [
    { x: 0, y: 0 },
    { x: 100, y: 100 },
  ];
  expect(clipLine(line, box)).toEqual([line]);
  expect(clipOutline(line, box)).toEqual(line);
  expect(clipLine([], box)).toEqual([]);
});

it('UIC-CHART-15.1 splits a line that leaves the plot and comes back', () => {
  const pieces = clipLine(
    [
      { x: 10, y: 50 },
      { x: 20, y: -1e6 },
      { x: 30, y: 50 },
    ],
    box,
  );
  expect(pieces).toHaveLength(2);
  expect(pieces.flat().every((point) => point.y >= box.top && point.y <= box.bottom)).toBe(true);
  expect(pieces[0]?.[0]).toEqual({ x: 10, y: 50 });
  expect(pieces[1]?.at(-1)).toEqual({ x: 30, y: 50 });
});

it('UIC-CHART-15.1 drops a line that passes beside the plot and fills one that surrounds it', () => {
  expect(
    clipLine(
      [
        { x: -500, y: 0 },
        { x: -400, y: 100 },
      ],
      box,
    ),
  ).toEqual([]);
  const around = clipOutline(
    [
      { x: -1e6, y: -1e6 },
      { x: 1e6, y: -1e6 },
      { x: 1e6, y: 1e6 },
      { x: -1e6, y: 1e6 },
    ],
    box,
  );
  expect(new Set(around.map((point) => `${point.x},${point.y}`))).toEqual(
    new Set([
      `${box.left},${box.top}`,
      `${box.right},${box.top}`,
      `${box.right},${box.bottom}`,
      `${box.left},${box.bottom}`,
    ]),
  );
});

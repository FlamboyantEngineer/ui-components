import { expect, it, vi } from 'vitest';
import { resolveLineGeometry } from './line-geometry.js';
import { pinLinePoints } from './line-pins.js';

const points = Array.from({ length: 200 }, (_, x) => ({ x, y: x % 10 === 5 ? 9 : 1 }));

/** Two dense series over the same x values, whose ids read alike, watching what each looks up. */
function layOutTwins() {
  const { lines } = resolveLineGeometry({
    series: [
      { series: 0, id: 1, points },
      { series: 1, id: '1', points },
    ],
    width: 60,
    height: 100,
    margin: { top: 0, right: 0, bottom: 0, left: 0 },
    timeZone: 'UTC',
    locale: 'en',
    downsample: true,
  });
  return lines.map((line) => ({ ...line, findValue: vi.fn(line.findValue) }));
}

it('UIC-CHART-6.6 pins a value downsampling left out on its own line and leaves the others unread', () => {
  const lines = layOutTwins();
  const [first, second] = lines;
  const kept = new Set(second?.points.map((point) => point.position));
  const left = points.find(({ x }) => !kept.has(x));
  const key = second?.points[0]?.key.replace('[0,', `[${left?.x},`) ?? '';
  const pinned = pinLinePoints(lines, [key, null]);
  expect(pinned[0]).toBe(first);
  expect(first?.findValue).not.toHaveBeenCalled();
  expect(pinned[1]?.points).toHaveLength(kept.size + 1);
  expect(pinned[1]?.points.find((point) => point.key === key)).toMatchObject({
    position: left?.x,
    value: left?.y,
    series: 1,
  });
  // A value that has left the data pins nothing.
  expect(pinLinePoints(lines, [key.replace(`[${left?.x},`, '[900,')])).toBe(lines);
});

import type { LineGeometry, LinePath } from './line-geometry.js';

/** A line with the value of `key` among its points, at its place along the series. */
function pinPoint(line: LinePath, key: string): LinePath {
  // Another line's value: no need to look through this one's.
  if (!key.startsWith(`${line.key}|`)) return line;
  if (line.points.some((point) => point.key === key)) return line;
  const pinned = line.findValue(key);
  if (!pinned) return line;
  const after = line.points.findIndex((point) => point.position > pinned.position);
  const at = after === -1 ? line.points.length : after;
  const points = line.points
    .toSpliced(at, 0, { ...pinned, index: 0 })
    .map((point, index) => ({ ...point, index }));
  return { ...line, points };
}

/**
 * The lines with the values a reader stands on drawn even where downsampling left them out: new
 * samples and a new width move every pixel column, and with it which of a column's values draw. A
 * value lies on the line its column already shows, so the path stays. The lines given come back
 * as they are while every such value is drawn, or has left the data.
 */
export function pinLinePoints(
  lines: LineGeometry['lines'],
  keys: ReadonlyArray<string | null>,
): LineGeometry['lines'] {
  const pinned = lines.map((line) =>
    keys.reduce((result, key) => (key === null ? result : pinPoint(result, key)), line),
  );
  return pinned.every((line, index) => line === lines[index]) ? lines : pinned;
}

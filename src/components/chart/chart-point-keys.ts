// Keyboard movement between a chart's drawn values (specs/CHART.md, UIC-CHART-4.3).

/** A drawn value a reader can focus: its series' position and its position along the series. */
export interface ChartPoint {
  key: string;
  series: number;
  index: number;
  /**
   * Where the value sits along the axis the series share, compared across series: a line's read x
   * (a number or a time). Defaults to `index`, a bar's category.
   */
  position?: number | undefined;
}

/** The keys that move along a series and across series. */
interface PointKeys {
  previous: string;
  next: string;
  previousSeries: string;
  nextSeries: string;
}

export const horizontalKeys: PointKeys = {
  previous: 'ArrowLeft',
  next: 'ArrowRight',
  previousSeries: 'ArrowUp',
  nextSeries: 'ArrowDown',
};

export const verticalKeys: PointKeys = {
  previous: 'ArrowUp',
  next: 'ArrowDown',
  previousSeries: 'ArrowLeft',
  nextSeries: 'ArrowRight',
};

/** The nearest point in the nearest drawn series in `step`'s direction. */
function findAcross(points: readonly ChartPoint[], from: ChartPoint, step: 1 | -1) {
  let target: ChartPoint | undefined;
  let seriesDistance = Infinity;
  let pointDistance = Infinity;
  for (const point of points) {
    const distance = (point.series - from.series) * step;
    if (distance <= 0 || distance > seriesDistance) continue;
    const proximity = Math.abs((point.position ?? point.index) - (from.position ?? from.index));
    if (distance < seriesDistance || proximity < pointDistance) {
      target = point;
      seriesDistance = distance;
      pointDistance = proximity;
    }
  }
  return target;
}

function findAlong(
  points: readonly ChartPoint[],
  from: ChartPoint,
  { key, keys }: { key: string; keys: PointKeys },
): ChartPoint | undefined {
  let target: ChartPoint | undefined;
  const isFirst = key === keys.next || key === 'Home';
  for (const point of points) {
    if (point.series !== from.series) continue;
    if (key === keys.previous && point.index >= from.index) continue;
    if (key === keys.next && point.index <= from.index) continue;
    if (!target || (isFirst ? point.index < target.index : point.index > target.index)) {
      target = point;
    }
  }
  return target;
}

/**
 * The point a key moves focus to from `from`, or `undefined` for a key that does not move it. Each
 * key scans the points once, without sorting them; keys outside navigation read none.
 */
export function findNextPoint(
  points: readonly ChartPoint[],
  from: ChartPoint,
  { key, keys }: { key: string; keys: PointKeys },
): ChartPoint | undefined {
  switch (key) {
    case keys.previous:
    case keys.next:
    case 'Home':
    case 'End':
      return findAlong(points, from, { key, keys });
    case keys.previousSeries:
      return findAcross(points, from, -1);
    case keys.nextSeries:
      return findAcross(points, from, 1);
    default:
      return undefined;
  }
}

/** Whether a key press chooses the focused value: Enter or Space alone, a held key once. */
export function isChoosingKey(event: KeyboardEvent): boolean {
  const { altKey, ctrlKey, metaKey, shiftKey, repeat } = event;
  if (altKey || ctrlKey || metaKey || shiftKey || repeat) return false;
  return event.key === 'Enter' || event.key === ' ';
}

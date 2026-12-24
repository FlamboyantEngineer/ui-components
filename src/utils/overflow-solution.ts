// The pure rules of `useOverflowItems`: which measured sizes still hold, and which items they keep
// in the row (specs/OVERFLOW-LIST.md).

import {
  type MeasureCache,
  type MeasuredCommit,
  type OverflowCollapseFrom,
  type OverflowMeasurement,
  type RenderedItems,
  resolveOverflowCount,
  tolerance,
} from './overflow-measure.js';

// oxlint-disable-next-line quality/no-unknown-returns -- a key of any type, compared only by identity
type ItemKey<T> = ((item: T) => unknown) | undefined;

/** A list and the sizes its items were last measured at. */
export interface KnownRow<T> extends OverflowMeasurement {
  items: readonly T[];
  /** The priorities and collapsing end the row had then. */
  orderKey: string;
  /**
   * The container or an item changed its width as the row hid items: the sizes depend on what
   * shows, so only rendering every item tells how many fit. Null until the row hid any.
   */
  isElastic: boolean | null;
}

const noItems: readonly never[] = Object.freeze([]);

export function isSameList<T>(left: readonly T[], right: readonly T[], getKey: ItemKey<T>) {
  if (left === right) return true;
  if (left.length !== right.length) return false;
  return left.every((item, index) => {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- both lists have the same length, checked above
    const other = right[index] as T;
    return getKey ? Object.is(getKey(item), getKey(other)) : Object.is(item, other);
  });
}

/** The sizes of `items` as last measured, or null when one of them never was. */
export function carrySizes<T>(
  known: KnownRow<T>,
  items: readonly T[],
  getKey: ItemKey<T>,
): readonly number[] | null {
  if (isSameList(known.items, items, getKey)) return known.sizes;
  const readKey = (item: T) => (getKey ? getKey(item) : item);
  const byKey = new Map(known.items.map((item, index) => [readKey(item), known.sizes[index]]));
  const sizes = items.flatMap((item) => byKey.get(readKey(item)) ?? []);
  return sizes.length === items.length ? sizes : null;
}

/** The priorities of `items` and the collapsing end, as one value to compare. */
export function toOrderKey<T>(
  items: readonly T[],
  collapseFrom: OverflowCollapseFrom,
  getPriority: ((item: T, index: number) => number) | undefined,
): string {
  const priorities = items.map((item, index) => {
    const priority = getPriority?.(item, index) ?? 0;
    return Number.isFinite(priority) ? priority : 0;
  });
  return [collapseFrom, ...priorities].join(',');
}

/** Item positions in the order they are kept: highest priority first, then from the kept end. */
export function resolveKeepOrder(orderKey: string): number[] {
  const [collapseFrom, ...values] = orderKey.split(',');
  const priorities = values.map(Number);
  return priorities
    .map((_, index) => index)
    .sort(
      (left, right) =>
        (priorities[right] ?? 0) - (priorities[left] ?? 0) ||
        (collapseFrom === 'start' ? right - left : left - right),
    );
}

/** How many items fit in the measured room, and at least `minVisible`. */
export function resolveVisibleCount(
  { sizes, available, gap, indicatorSize }: OverflowMeasurement,
  order: readonly number[],
  minVisible: number,
): number {
  const kept = order.map((index) => sizes[index] ?? 0);
  const count = resolveOverflowCount({ sizes: kept, available, gap, indicatorSize });
  return Math.min(sizes.length, Math.max(minVisible, count));
}

/** The items shown and hidden when the first `visibleCount` in keep order stay. */
export function splitItems<T>(
  items: readonly T[],
  visibleCount: number,
  order: readonly number[],
): RenderedItems<T> {
  const indices = items.map((_, index) => index);
  if (visibleCount >= items.length) {
    return { visibleItems: items, hiddenItems: noItems, visibleIndices: indices };
  }
  const kept = new Set(order.slice(0, visibleCount));
  const visibleIndices = indices.filter((index) => kept.has(index));
  return {
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- indices are positions in items
    visibleItems: visibleIndices.map((index) => items[index] as T),
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- indices are positions in items
    hiddenItems: indices.flatMap((index) => (!kept.has(index) ? [items[index] as T] : [])),
    visibleIndices,
  };
}

const isNear = (left: number, right: number) => Math.abs(left - right) <= tolerance;

/** Whether two measurements of the same items found the same item sizes. */
function hasSameSizes(left: OverflowMeasurement, right: OverflowMeasurement): boolean {
  return left.sizes.every((size, index) => isNear(size, right.sizes[index] ?? 0));
}

/** Whether hiding items changed the width of the container or of an item that stayed. */
function isElasticRow(before: OverflowMeasurement, after: OverflowMeasurement): boolean {
  return !isNear(before.roomWidth, after.roomWidth) || !hasSameSizes(before, after);
}

/** Whether nothing the row is solved from changed. */
function isSameMeasurement(left: OverflowMeasurement, right: OverflowMeasurement): boolean {
  return (
    !isElasticRow(left, right) &&
    isNear(left.available, right.available) &&
    isNear(left.gap, right.gap) &&
    isNear(left.indicatorSize, right.indicatorSize)
  );
}

/** The row to solve after `next` was measured; the first commit that hides items shows if it is elastic. */
export function updateRow<T>(
  solved: KnownRow<T>,
  next: OverflowMeasurement & Pick<KnownRow<T>, 'items' | 'orderKey'>,
  hidesItems: boolean,
): KnownRow<T> {
  const isElastic = solved.isElastic ?? (hidesItems ? isElasticRow(solved, next) : null);
  return { ...next, isElastic };
}

/** Whether solving the updated row would show what the solved one shows. */
export function isSettledRow<T>(solved: KnownRow<T>, updated: KnownRow<T>, getKey: ItemKey<T>) {
  return (
    isSameMeasurement(solved, updated) &&
    solved.isElastic === updated.isElastic &&
    isSameList(solved.items, updated.items, getKey)
  );
}

/**
 * Whether the fewest items a row may show already fill it. They then shrink and grow with the row,
 * and no hidden item can return whatever its size is.
 */
function isFilledByMinimum(
  { sizes, available, gap, indicatorSize }: OverflowMeasurement,
  visibleIndices: readonly number[],
  minVisible: number,
): boolean {
  if (visibleIndices.length > minVisible) return false;
  const used = visibleIndices.reduce((sum, index) => sum + (sizes[index] ?? 0) + gap, 0);
  return used + indicatorSize >= available - tolerance;
}

/**
 * Whether to throw away the sizes kept for hidden items, since a shown one changed its own size. In
 * an elastic row, items also change size because others came or went, which says nothing; and until
 * the row has room for another item, the doubt is only noted in `measured`.
 */
export function discardsSizes<T>(
  { isElastic }: KnownRow<T>,
  next: MeasuredCommit,
  {
    measured,
    rendered,
    minVisible = 0,
  }: { measured: MeasureCache; rendered: RenderedItems<T>; minVisible: number | undefined },
): boolean {
  if (rendered.hiddenItems.length === 0) {
    measured.isDoubtful = false;
    return false;
  }
  if (next.hasResized && (isElastic === false || (isElastic === true && next.isSameShown))) {
    measured.isDoubtful = true;
  }
  return measured.isDoubtful && !isFilledByMinimum(next, rendered.visibleIndices, minVisible);
}

/**
 * Whether two lists hold the same items in the same order, compared by `isSame` (`Object.is`);
 * never without `before`.
 */
export function isSameList<T>(
  before: readonly T[] | null | undefined,
  now: readonly T[],
  isSame: (item: T, other: T | undefined) => boolean = Object.is,
): boolean {
  if (!before || before.length !== now.length) return false;
  return before.every((item, index) => isSame(item, now[index]));
}

/** Whether two sets hold the same values. */
export function isSameSet<T>(left: ReadonlySet<T>, right: ReadonlySet<T>): boolean {
  return left.size === right.size && [...left].every((value) => right.has(value));
}

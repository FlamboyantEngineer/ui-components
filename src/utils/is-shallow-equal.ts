/**
 * Whether two objects hold the same own keys with the same values (`Object.is`), such as two
 * measurements a component compares to skip a redundant state update. `null` and `undefined` equal
 * only themselves.
 */
export function isShallowEqual<T extends object>(
  left: T | null | undefined,
  right: T | null | undefined,
): boolean {
  if (left === right) return true;
  if (!left || !right) return false;
  let count = 0;
  for (const key in left) {
    if (!Object.hasOwn(left, key)) continue;
    if (!Object.hasOwn(right, key) || !Object.is(left[key], right[key])) return false;
    count += 1;
  }
  return count === Object.keys(right).length;
}

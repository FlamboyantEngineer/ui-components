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
  const entries = Object.entries(left);
  const rightValues = new Map(Object.entries(right));
  if (entries.length !== rightValues.size) return false;
  return entries.every(
    ([key, value]) => rightValues.has(key) && Object.is(value, rightValues.get(key)),
  );
}

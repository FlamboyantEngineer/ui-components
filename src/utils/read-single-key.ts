/**
 * The one key of a single selection, as React Aria reports it: `undefined` for none, and for `'all'`,
 * which a single selection never means.
 */
export function readSingleKey<K>(keys: 'all' | ReadonlySet<K>): K | undefined {
  if (keys === 'all') return undefined;
  const [key] = keys;
  return key;
}

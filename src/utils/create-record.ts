/**
 * An empty record that inherits nothing, so a key such as `__proto__` or `toString` is a key like
 * any other.
 */
export function createRecord<V>(): Record<string, V> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- Object.create(null) is an empty record with no inherited keys; entries are only read after they are set.
  return Object.create(null) as Record<string, V>;
}

const snapshots = new WeakMap<object, readonly unknown[]>();

/** Retains a one-shot iterator's values while reusable collections remain live. */
export function materializeIterator<T>(items: Iterable<T>): Iterable<T> {
  if (
    ((typeof items !== 'object' || items === null) && typeof items !== 'function') ||
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- probing for next() on an iterable to tell a one-shot iterator
    typeof (items as Partial<Iterator<T>>).next !== 'function'
  ) {
    return items;
  }
  const cached = snapshots.get(items);
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- the snapshot was stored for these items, so it holds their values
  if (cached) return cached as readonly T[];
  const iterator = items[Symbol.iterator]();
  const source = { [Symbol.iterator]: () => iterator };
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- comparing identity only; the iterator came from these items
  if (iterator !== (items as IterableIterator<T>)) return source;
  const values = Array.from(source);
  snapshots.set(items, values);
  return values;
}

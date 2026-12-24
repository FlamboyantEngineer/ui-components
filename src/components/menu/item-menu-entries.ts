/** An item menu's entries: one list for every item, or a function of the item that returns them. */
export type ItemMenuEntries<T, E> = readonly E[] | ((item: T) => readonly E[]);

/** The entries of `item`'s menu; none without a menu. */
export function readItemMenuEntries<T, E>(
  entries: ItemMenuEntries<T, E> | undefined,
  item: T,
): readonly E[] {
  return typeof entries === 'function' ? entries(item) : (entries ?? []);
}

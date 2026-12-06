// The one threshold of automatic virtualization, shared by every collection that virtualizes by
// itself (specs/TABLE.md UIC-TABLE-7.3, TREE.md UIC-TREE-4.5 and the lists, boards and matrices).

/** Above this many items, a collection that loses nothing visible by it virtualizes by itself. */
export const AUTOMATIC_VIRTUALIZATION_COUNT = 100;

/**
 * Whether a collection virtualizes: as `virtualized` says when the owner sets it, otherwise when it
 * draws more than 100 items. `count` is `undefined` when the collection cannot count its items
 * (rows given as elements), which keeps every item drawn.
 */
export function shouldVirtualize(
  count: number | undefined,
  virtualized: boolean | undefined,
): boolean {
  if (virtualized !== undefined) return virtualized;
  return count !== undefined && count > AUTOMATIC_VIRTUALIZATION_COUNT;
}

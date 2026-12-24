/** The keys that move along a row in reading order: Right is forward, or Left in a right-to-left page. */
export function readInlineKeys(isRightToLeft: boolean): { forward: string; backward: string } {
  return isRightToLeft
    ? { forward: 'ArrowLeft', backward: 'ArrowRight' }
    : { forward: 'ArrowRight', backward: 'ArrowLeft' };
}

/** The keys that step through a list from top to bottom. */
const downKeys = { forward: 'ArrowDown', backward: 'ArrowUp' };

/**
 * The index a key moves to from `index` among `count` items: a step by the arrow keys, which stop
 * at either end, and the first or last item by Home or End. `undefined` for every other key.
 */
export function stepIndex(
  key: string,
  { index, count }: { index: number; count: number },
  { forward, backward } = downKeys,
): number | undefined {
  if (key === forward) return Math.min(count - 1, index + 1);
  if (key === backward) return Math.max(0, index - 1);
  if (key === 'Home') return 0;
  return key === 'End' ? count - 1 : undefined;
}

/** What a focus manager does for each key that moves focus through a column. */
export const columnFocusMoves: ReadonlyMap<
  string,
  'focusNext' | 'focusPrevious' | 'focusFirst' | 'focusLast'
> = new Map([
  ['ArrowDown', 'focusNext'],
  ['ArrowUp', 'focusPrevious'],
  ['Home', 'focusFirst'],
  ['End', 'focusLast'],
]);

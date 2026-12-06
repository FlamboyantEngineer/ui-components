// Reads the keys a selection callback received, refusing the `'all'` selection a test did not expect.

import type { Key, Selection } from '../src/core/props.js';

/** The selected keys in order; throws when the whole collection was selected. */
export function keysOf(selection: Selection): Key[] {
  if (selection === 'all') throw new Error('Expected selected keys, not every item.');
  return [...selection];
}

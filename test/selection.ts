// Selections: the keys a callback received, and text selected in the page.

import type { Key, Selection } from '../src/core/props.js';
import { requireDefined } from '../src/utils/require-defined.js';

/** The selected keys in order; throws when the whole collection was selected. */
export function keysOf(selection: Selection): Key[] {
  if (selection === 'all') throw new Error('Expected selected keys, not every item.');
  return [...selection];
}

/** Selects the characters of `node` from `start` to `end`, as a reader would. */
export function selectText(node: Node, start: number, end: number) {
  const range = document.createRange();
  range.setStart(node, start);
  range.setEnd(node, end);
  const selection = requireDefined(document.getSelection());
  selection.removeAllRanges();
  selection.addRange(range);
}

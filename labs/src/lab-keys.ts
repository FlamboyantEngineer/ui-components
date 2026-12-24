// Reads a set of keys out as text, for the labs that show what is selected or expanded.

import type { Key } from '../../src/core/props.js';

/** The keys in order, `all` for a selection of everything, or `none`. */
export function formatKeys(keys: 'all' | Iterable<Key>): string {
  return keys === 'all' ? 'all' : [...keys].map(String).join(', ') || 'none';
}

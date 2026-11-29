'use client';

import { useMemo } from 'react';
import type { Key, Selection } from '../core/props.js';
import { materializeIterator } from './materialize-iterator.js';
import { useStableArray } from './use-stable-array.js';

const noKeys: readonly Key[] = [];

export function useKeySet(keys: Iterable<Key>): Set<Key>;
export function useKeySet(keys: Iterable<Key> | undefined): Set<Key> | undefined;
/** Keeps a stable set while the keys stay the same, rereading mutable inputs and retaining iterators. */
export function useKeySet(keys: Iterable<Key> | undefined): Set<Key> | undefined {
  const list = useStableArray(keys === undefined ? noKeys : Array.from(materializeIterator(keys)));
  const isGiven = keys !== undefined;
  return useMemo(() => (isGiven ? new Set(list) : undefined), [isGiven, list]);
}

/** A collection selection also accepts all current and future rows. */
export function useKeySelection(keys: Iterable<Key> | 'all' | undefined): Selection | undefined {
  const selected = useKeySet(keys === 'all' ? undefined : keys);
  return keys === 'all' ? 'all' : selected;
}

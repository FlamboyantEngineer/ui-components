'use client';

import { useMemo, useState } from 'react';
import { useControlledHandover } from '../core/controllable-state.js';
import type { SelectionProps } from '../core/events.js';
import type { Key, Selection, SelectionMode } from '../core/props.js';
import { materializeIterator } from './materialize-iterator.js';

/**
 * The selection as its mode shows it: a single selection shows the first selected key alone, also
 * when a change of mode or the host leaves it more, and none of `'all'`.
 */
export function useModeSelection<S extends Iterable<Key> | 'all'>(
  selection: S,
  selectionMode: SelectionMode | undefined,
): S | Set<Key> {
  const isSingle = selectionMode === 'single';
  const [first, second] = !isSingle || selection === 'all' ? [] : materializeIterator(selection);
  const only = useMemo(() => new Set(first === undefined ? [] : [first]), [first]);
  return isSingle && (selection === 'all' || second !== undefined) ? only : selection;
}

/**
 * A collection's selection, held here while uncontrolled. A collection that mounts React Aria's
 * list afresh (to virtualize, or to change layout) would otherwise start again from
 * `defaultSelectedKeys` and lose the reader's picks without reporting a change.
 */
export function useHeldSelection({
  selectedKeys,
  defaultSelectedKeys,
  onSelectionChange,
  selectionMode,
}: Pick<
  SelectionProps,
  'selectionMode' | 'selectedKeys' | 'defaultSelectedKeys' | 'onSelectionChange'
>) {
  const [own, setOwn] = useState<Iterable<Key> | 'all'>(() =>
    defaultSelectedKeys === 'all'
      ? 'all'
      : Array.from(materializeIterator(defaultSelectedKeys ?? [])),
  );
  useControlledHandover(selectedKeys, setOwn);
  const isControlled = selectedKeys !== undefined;
  const shown = useModeSelection(selectedKeys ?? own, selectionMode);
  return {
    selectedKeys: shown,
    onSelectionChange: (keys: Selection) => {
      if (!isControlled) setOwn(keys);
      onSelectionChange?.(keys);
    },
  };
}

'use client';

import type { Key, SelectionValue, ValueSelectionMode } from '../../core/props.js';
import { type PendingChangeHandler, usePendingChange } from './pending-change.js';

export type SegmentedChoiceSelectionMode = ValueSelectionMode;

/** One value or none for a single choice, the pressed values for a multiple one. */
export type SegmentedChoiceValue<
  M extends SegmentedChoiceSelectionMode = 'single',
  K extends Key = Key,
> = SelectionValue<K, M>;

interface ChoiceSelectionOptions<M extends SegmentedChoiceSelectionMode, K extends Key> {
  options: readonly { id: K }[];
  selectionMode?: M | undefined;
  value?: SegmentedChoiceValue<M, K> | undefined;
  defaultValue?: SegmentedChoiceValue<M, K> | undefined;
  onChange?: PendingChangeHandler<SegmentedChoiceValue<M, K>> | undefined;
  isInherited: boolean;
  isClearable: boolean;
  isReadOnly: boolean;
}

export interface ChoiceSelection {
  selectionMode: SegmentedChoiceSelectionMode;
  /** A change waits for the promise `onChange` returned. */
  isPending: boolean;
  selectedKeys: Key[];
  onSelectionChange: (keys: Set<Key>) => void;
  /** Puts back the value in effect at mount, for a native form reset. */
  reset: () => void;
}

/**
 * A value read as the value of mode `M`. Callers pass the shape of their mode: an array for a
 * multiple choice, one value or `null` for a single one.
 */
function asModeValue<M extends SegmentedChoiceSelectionMode, K extends Key>(
  value: K | K[] | null,
): SegmentedChoiceValue<M, K> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- SelectionValue<Key, M> is Key[] for 'multiple' and Key | null otherwise; each caller passes its mode's shape.
  return value as SegmentedChoiceValue<M, K>;
}

/** What picking the selected segment of a single choice again commits, if anything. */
function resolveRepick<K extends Key>(
  current: K | null,
  { isInherited, isClearable }: { isInherited: boolean; isClearable: boolean },
): K | null | undefined {
  if (current === null) return undefined;
  if (isInherited) return current;
  return isClearable ? null : undefined;
}

/**
 * The group's selection mode, selected keys and selection handler. A single choice applies the
 * rules for picking the selected segment again; a multiple one reports its values in option order.
 */
export function useChoiceSelection<M extends SegmentedChoiceSelectionMode, K extends Key>({
  options,
  selectionMode,
  value,
  defaultValue,
  onChange,
  isInherited,
  isClearable,
  isReadOnly,
}: ChoiceSelectionOptions<M, K>): ChoiceSelection {
  const isMultiple = selectionMode === 'multiple';
  const empty = asModeValue<M, K>(isMultiple ? [] : null);
  const {
    value: current,
    isPending,
    change: commit,
    reset,
  } = usePendingChange(value, defaultValue ?? empty, onChange);
  const shown: K | K[] | null = current;

  if (isMultiple) {
    return {
      selectionMode: 'multiple',
      isPending,
      reset,
      selectedKeys: Array.isArray(shown) ? [...shown] : [],
      onSelectionChange: (keys) => {
        if (isReadOnly) return;
        const picked = options.map((option) => option.id).filter((key) => keys.has(key));
        commit(asModeValue<M, K>(picked));
      },
    };
  }
  const single = Array.isArray(shown) ? null : shown;
  return {
    selectionMode: 'single',
    isPending,
    reset,
    selectedKeys: single === null ? [] : [single],
    // React Aria reports an empty selection when the selected segment is picked again.
    onSelectionChange: (keys) => {
      if (isReadOnly) return;
      const [key] = keys;
      const picked = options.find((option) => option.id === key)?.id;
      const next = key === undefined ? resolveRepick(single, { isInherited, isClearable }) : picked;
      if (next !== undefined) commit(asModeValue<M, K>(next));
    },
  };
}

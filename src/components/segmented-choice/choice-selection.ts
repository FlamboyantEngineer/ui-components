'use client';

import type { Key, SelectionValue, ValueSelectionMode } from '../../core/props.js';
import { type PendingChangeHandler, usePendingChange } from './pending-change.js';

export type SegmentedChoiceSelectionMode = ValueSelectionMode;

/** One value or none for a single choice, the pressed values for a multiple one. */
export type SegmentedChoiceValue<M extends SegmentedChoiceSelectionMode = 'single'> =
  SelectionValue<string, M>;

interface ChoiceSelectionOptions<M extends SegmentedChoiceSelectionMode> {
  options: readonly { value: string }[];
  selectionMode?: M | undefined;
  value?: SegmentedChoiceValue<M> | undefined;
  defaultValue?: SegmentedChoiceValue<M> | undefined;
  onChange?: PendingChangeHandler<SegmentedChoiceValue<M>> | undefined;
  isInherited: boolean;
  isClearable: boolean;
  isReadOnly: boolean;
}

export interface ChoiceSelection {
  selectionMode: SegmentedChoiceSelectionMode;
  /** A change waits for the promise `onChange` returned. */
  isPending: boolean;
  selectedKeys: string[];
  onSelectionChange: (keys: Set<Key>) => void;
  /** Puts back the value in effect at mount, for a native form reset. */
  reset: () => void;
}

/**
 * A value read as the value of mode `M`. Callers pass the shape of their mode: an array for a
 * multiple choice, one value or `null` for a single one.
 */
function asModeValue<M extends SegmentedChoiceSelectionMode>(
  value: string | string[] | null,
): SegmentedChoiceValue<M> {
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- SelectionValue<string, M> is string[] for 'multiple' and string | null otherwise; each caller passes its mode's shape.
  return value as SegmentedChoiceValue<M>;
}

/** What picking the selected segment of a single choice again commits, if anything. */
function resolveRepick(
  current: string | null,
  { isInherited, isClearable }: { isInherited: boolean; isClearable: boolean },
): string | null | undefined {
  if (current === null) return undefined;
  if (isInherited) return current;
  return isClearable ? null : undefined;
}

/**
 * The group's selection mode, selected keys and selection handler. A single choice applies the
 * rules for picking the selected segment again; a multiple one reports its values in option order.
 */
export function useChoiceSelection<M extends SegmentedChoiceSelectionMode>({
  options,
  selectionMode,
  value,
  defaultValue,
  onChange,
  isInherited,
  isClearable,
  isReadOnly,
}: ChoiceSelectionOptions<M>): ChoiceSelection {
  const isMultiple = selectionMode === 'multiple';
  const empty = asModeValue<M>(isMultiple ? [] : null);
  const {
    value: current,
    isPending,
    change: commit,
    reset,
  } = usePendingChange(value, defaultValue ?? empty, onChange);
  const shown: string | string[] | null = current;

  if (isMultiple) {
    return {
      selectionMode: 'multiple',
      isPending,
      reset,
      selectedKeys: typeof shown === 'string' || shown === null ? [] : [...shown],
      onSelectionChange: (keys) => {
        if (isReadOnly) return;
        const picked = options.map((option) => option.value).filter((key) => keys.has(key));
        commit(asModeValue<M>(picked));
      },
    };
  }
  const single = typeof shown === 'string' ? shown : null;
  return {
    selectionMode: 'single',
    isPending,
    reset,
    selectedKeys: single === null ? [] : [single],
    // React Aria reports an empty selection when the selected segment is picked again.
    onSelectionChange: (keys) => {
      if (isReadOnly) return;
      const [picked] = keys;
      const next =
        picked === undefined ? resolveRepick(single, { isInherited, isClearable }) : String(picked);
      if (next !== undefined) commit(asModeValue<M>(next));
    },
  };
}

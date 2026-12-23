'use client';

import { type KeyboardEvent, type Ref, useId, useMemo, useState } from 'react';
import { useControllableState } from '../../core/controllable-state.js';
import type { BaseProps, Key } from '../../core/props.js';
import { isComposingKey } from '../../utils/is-composing-key.js';
import { nodeOf } from '../../utils/is-element.js';
import { useCloseWhenLocked } from '../../utils/use-close-when-locked.js';
import { useStableArray } from '../../utils/use-stable-array.js';
import { type FieldState, flattenPickerItems } from '../field/field.js';
import type { SelectFieldOptionRenderer } from './select-option.js';
import {
  type ChosenSelectOption,
  diffSelectKeys,
  indexSelectOptions,
  mergeSelectOptions,
  orderSelectKeys,
  resolveSelectOptions,
  type SelectFieldItem,
  toSelectKeys,
} from './select-options.js';
import type { SelectSearch } from './select-search.js';

/** A select field's value with its selection mode erased. */
export type SelectKeysValue = Key | Key[] | null;

export interface SelectConfig {
  options: readonly SelectFieldItem[];
  placeholder?: string | undefined;
  emptyLabel?: string | undefined;
  isFilterable?: boolean | undefined;
  search?: SelectSearch | undefined;
  isClearable?: boolean | undefined;
  maxValues?: number | undefined;
  renderOption?: SelectFieldOptionRenderer | undefined;
  virtualized?: boolean | undefined;
  isOpen?: boolean | undefined;
  defaultOpen?: boolean | undefined;
  onOpenChange?: ((isOpen: boolean) => void) | undefined;
  name?: string | undefined;
  triggerRef?: Ref<HTMLButtonElement> | undefined;
  /** Attributes and hook classes for the portalled popover, independent of the field. */
  popoverProps?: BaseProps | undefined;
}

interface SelectModelProps extends SelectConfig {
  state: FieldState<SelectKeysValue>;
  isMultiple: boolean;
}

function isSeedKey(event: KeyboardEvent<HTMLElement>): boolean {
  if (event.key.length !== 1 || event.key === ' ') return false;
  if (event.ctrlKey || event.metaKey || event.altKey || isComposingKey(event.nativeEvent))
    return false;
  return event.currentTarget.contains(nodeOf(event.target));
}

// One empty set for every list that blocks nothing, so the rows that depend on it stay cached.
const noBlockedKeys: ReadonlySet<Key> = new Set();

const noKeys: readonly Key[] = [];
const noOptions: readonly SelectFieldItem[] = [];
const noDiff = {
  added: new Set(),
  removed: [],
} satisfies { added: ReadonlySet<Key>; removed: readonly Key[] };

function isAtSelectionLimit(count: number, maxValues = Infinity): boolean {
  return count >= maxValues;
}

/** The options a multiple select at its `maxValues` blocks: every one it has not chosen. */
function findBlockedKeys(
  keys: readonly Key[],
  known: readonly { id: Key }[],
  maxValues: number | undefined,
): ReadonlySet<Key> {
  if (!isAtSelectionLimit(keys.length, maxValues)) return noBlockedKeys;
  const chosen = new Set(keys);
  return new Set(
    known.flatMap((option) => {
      const key = option.id;
      return !chosen.has(key) ? [key] : [];
    }),
  );
}

/** The chosen keys; `''` stands for no value, as a native select's, unless an option has that id. */
function toChosenKeys(value: SelectKeysValue | undefined, known: readonly { id: Key }[]): Key[] {
  return value === '' && known.some((option) => option.id === '') ? [''] : toSelectKeys(value);
}

/**
 * The chosen, committed, listed and known options. A single select with an `emptyLabel` lists an
 * extra first option, under a generated key, that stands for no value.
 */
export function useSelectModel({ state, isMultiple, ...config }: SelectModelProps) {
  const emptyKey = useId();
  const { options, search } = config;
  const seen = search?.seen;
  const remote = search?.isRemote ? search : null;
  // The latest loader result of an option wins over earlier ones and over the seed `options`, so a
  // row, the trigger and a chip draw the same version of it.
  const flat = useMemo(() => flattenPickerItems(options), [options]);
  const known = useMemo(() => mergeSelectOptions(seen ?? [], flat), [seen, flat]);
  const byKey = useMemo(() => indexSelectOptions(known), [known]);
  // The keys keep their identity while they hold the same values, so the chosen options, the
  // diff and the chips drawn from them are not rebuilt by a render that changes no choice.
  const keys = useStableArray(toChosenKeys(state.value, known));
  const committedKeys = useStableArray(
    state.isDirty ? toChosenKeys(state.committedValue, known) : noKeys,
  );
  const resolved = useMemo(() => resolveSelectOptions(keys, byKey), [keys, byKey]);
  // Kept while the options are the same ones, as a searched select's host often writes `options={[]}`.
  const chosen = useStableArray(resolved);
  const diff = useMemo(
    () => (committedKeys === noKeys ? noDiff : diffSelectKeys(keys, committedKeys)),
    [keys, committedKeys],
  );
  const { emptyLabel } = config;
  const empty: ChosenSelectOption | null = useMemo(
    () =>
      emptyLabel && !isMultiple ? { id: emptyKey, label: emptyLabel, isMissing: false } : null,
    [emptyLabel, isMultiple, emptyKey],
  );
  const results = remote?.results;
  // A remote search lists its results alone, whatever `options` its host writes.
  const local = results ? noOptions : options;
  // The listed items and blocked keys keep their identity while what they are made of does, so a
  // render that changes neither builds no row and no collection again.
  const listed = useMemo(() => {
    const items = results ? mergeSelectOptions(chosen, results) : local;
    return empty ? [empty, ...items] : items;
  }, [chosen, results, local, empty]);
  const removed = useMemo(() => resolveSelectOptions(diff.removed, byKey), [diff, byKey]);
  const { maxValues } = config;
  const blockedKeys = useMemo(
    () => (isMultiple ? findBlockedKeys(keys, known, maxValues) : noBlockedKeys),
    [isMultiple, keys, known, maxValues],
  );
  return {
    search: remote,
    /** The `options` with their groups flattened. */
    flat,
    known,
    keys,
    chosen,
    empty,
    added: diff.added,
    removed,
    blockedKeys,
    /** A multiple select holds `maxValues` keys or more, whatever options are known. */
    isFull: isMultiple && isAtSelectionLimit(keys.length, maxValues),
    listed,
    /** A single select's chosen option, the empty option standing for no value. */
    single: isMultiple ? null : (chosen[0] ?? empty),
    /** The committed option a single select's edit replaced. */
    previous: isMultiple ? null : (removed[0] ?? null),
  };
}

export type SelectModel = ReturnType<typeof useSelectModel>;

/** Open state (controlled or held here), the filter text and the actions that commit keys. */
export function useSelectActions(
  { state, isMultiple, ...config }: SelectModelProps,
  model: SelectModel,
  isFilterable: boolean,
) {
  const [open, setOwnOpen] = useControllableState(
    config.isOpen,
    Boolean(config.defaultOpen),
    config.onOpenChange,
  );
  const [filterText, setFilterText] = useState('');
  const isOpen = !state.isReadOnly && !state.isDisabled && open;
  const setOpen = (next: boolean) => {
    if (!next || (!state.isReadOnly && !state.isDisabled)) setOwnOpen(next);
  };
  const changeFilter = (text: string) => {
    setFilterText(text);
    model.search?.search(text);
  };
  useCloseWhenLocked(open, state.isReadOnly || state.isDisabled, () => {
    changeFilter('');
    setOwnOpen(false);
  });
  const commitKeys = (next: readonly Key[]) => {
    const ordered = orderSelectKeys(next, model.known).filter((key) => key !== model.empty?.id);
    // A multiple select never grows past `maxValues`; a removal is always taken.
    const isOverLimit =
      isMultiple &&
      config.maxValues !== undefined &&
      ordered.length > config.maxValues &&
      ordered.length > model.keys.length;
    if (isOverLimit) return;
    state.setValue(isMultiple ? ordered : (ordered[0] ?? null));
    state.commit();
  };
  return {
    isOpen,
    filterText,
    changeFilter,
    commitKeys,
    changeOpen: (next: boolean) => {
      if (!next) changeFilter('');
      setOpen(next);
    },
    seedFilter: (event: KeyboardEvent<HTMLElement>) => {
      const isEditable = !state.isReadOnly && !state.isDisabled;
      if (!isFilterable || isOpen || !isEditable || !isSeedKey(event)) return;
      event.preventDefault();
      event.stopPropagation();
      changeFilter(event.key);
      setOpen(true);
    },
  };
}

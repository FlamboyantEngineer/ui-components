'use client';

import { useMemo } from 'react';
import type { Key } from '../../core/props.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { useEqualValue } from '../../utils/use-equal-value.js';
import { isSameArray } from '../../utils/use-stable-array.js';
import { isPickerSection } from '../field/field-picker-items.js';
import type { ComboboxItem } from './combobox-options.js';

type Value = Key | Key[] | null | undefined;

/**
 * The value as React Aria's keys. A list keeps each key once, its first time, as a collection
 * holds a key once: stored data that repeats one reads as the list without the repeat, which the
 * next `onChange` reports.
 */
function encodeComboboxValue(value: Value): Value {
  if (value === null || value === undefined) return value;
  return Array.isArray(value) ? [...new Set(value.map(toCollectionKey))] : toCollectionKey(value);
}

function isSameValue(kept: Value, next: Value): boolean {
  return Array.isArray(kept) && Array.isArray(next) ? isSameArray(kept, next) : kept === next;
}

/**
 * The encoded values. React Aria empties the typed text of a multiple combobox whose value is
 * another list than on the last render, so a list with the same ids in the same order keeps its
 * identity, however often the host builds it afresh.
 */
export function useComboboxValues(value: Value, defaultValue: Value) {
  return {
    value: useEqualValue(encodeComboboxValue(value), isSameValue),
    defaultValue: useMemo(() => encodeComboboxValue(defaultValue), [defaultValue]),
  };
}

export function decodeComboboxValue(value: Exclude<Value, undefined>): Exclude<Value, undefined> {
  if (value === null) return value;
  return Array.isArray(value) ? value.map(fromCollectionKey) : fromCollectionKey(value);
}

export function encodeComboboxItems(items: Iterable<ComboboxItem>): ComboboxItem[] {
  return Array.from(items, (item) =>
    isPickerSection(item)
      ? {
          ...item,
          id: `section-${toCollectionKey(item.id)}`,
          options: item.options.map((option) => ({ ...option, id: toCollectionKey(option.id) })),
        }
      : { ...item, id: toCollectionKey(item.id) },
  );
}

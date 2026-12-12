'use client';

import { type RefObject, useContext, useLayoutEffect, useState } from 'react';
import { DataSlotNames } from '../../core/data-slot-names.js';
import type { AriaLabellingProps } from '../../core/events.js';
import type { Key } from '../../core/props.js';
import { useText } from '../../core/provider.js';
import { commonStrings, fieldStrings } from '../../core/strings/index.js';
import { ComboBoxStateContext } from '../../primitives/index.js';
import { containsFocus } from '../../utils/composed-focus.js';
import { fromCollectionKey } from '../../utils/from-collection-key.js';
import { getElementByIdFrom } from '../../utils/owner-window.js';
import { toCollectionKey } from '../../utils/to-collection-key.js';
import { Icon, toIconProps } from '../icon/icon.js';
import { Tag, TagGroup, type TagGroupSize } from '../tag-group/tag-group.js';
import { comboboxHooks as hooks } from './combobox-hooks.js';
import type { ComboboxOption } from './combobox-options.js';
import { useMarkedAction } from './combobox-reasons.js';

export interface ComboboxChipsProps {
  /** The combobox's label text, which names the group of chips. */
  label: string;
  /** The options the suggestions list now, to label the chips. */
  options: readonly ComboboxOption[];
  /** Options that name chosen ids the suggestions do not list now. */
  known: readonly ComboboxOption[];
  /** A scoped picker owns label history, including when that history expires. */
  isSearchScoped?: boolean | undefined;
  size: TagGroupSize;
  /** Chips offer a remove button and answer Delete and Backspace. */
  isEditable: boolean;
  /** The combobox's input, which takes focus when the last chip goes from under it. */
  inputRef: RefObject<HTMLInputElement | null>;
}

/**
 * The chosen options, in value order. An option the suggestions no longer list is named by the known
 * option with its id, or keeps the label it last had; a key neither ever named shows itself.
 */
function useChosenOptions(
  options: readonly ComboboxOption[],
  known: readonly ComboboxOption[],
  isSearchScoped: boolean,
): ComboboxOption[] {
  const state = useContext(ComboBoxStateContext);
  const [remembered, setRemembered] = useState<ReadonlyMap<Key, ComboboxOption>>(new Map());
  const keys = Array.isArray(state?.value)
    ? (state.value as readonly Key[]).map(fromCollectionKey)
    : [];
  const listed = new Map([...known, ...options].map((option) => [option.id, option]));
  const next = new Map<Key, ComboboxOption>();
  for (const key of keys) {
    const option = listed.get(key) ?? (isSearchScoped ? undefined : remembered.get(key));
    if (option) next.set(key, option);
  }
  // Remember committed choices during render, retaining their latest labels and icons.
  if (
    next.size !== remembered.size ||
    [...next].some(([key, option]) => remembered.get(key) !== option)
  ) {
    setRemembered(next);
  }
  return keys.map((key) => next.get(key) ?? { id: key, label: String(key) });
}

interface ChipsLabelOptions {
  /** The combobox's own naming. */
  aria: AriaLabellingProps;
  /** The combobox shows chips; otherwise nothing is read. */
  isEnabled: boolean;
  /** The combobox's input, whose tree `aria-labelledby` ids are found in. */
  inputRef: RefObject<Element | null>;
}

/**
 * The text naming a multiple combobox, which names its chips: `aria-label` as given, else the text
 * of the elements `aria-labelledby` names, read once they render, so a label drawn as markup or
 * named elsewhere (a field's label) still names the chips.
 */
export function useChipsLabel({ aria, isEnabled, inputRef }: ChipsLabelOptions) {
  const given = aria['aria-label'];
  const labelledBy = aria['aria-labelledby'];
  const [read, setRead] = useState('');
  useLayoutEffect(() => {
    if (!isEnabled || given !== undefined || !labelledBy) return;
    const sources = labelledBy.split(/\s+/).map((id) => getElementByIdFrom(inputRef.current, id));
    setRead(
      sources
        .map((source) => source?.textContent?.trim() ?? '')
        .filter(Boolean)
        .join(' '),
    );
  }, [isEnabled, given, labelledBy, inputRef]);
  return given ?? read;
}

/** The chips are named as shadcn/ui's (UIC-COMBOBOX-3.8). */
const chipSlotNames = {
  'ui-tag-group__tag': 'combobox-chip',
  'ui-tag-group__remove': 'combobox-chip-remove',
};

/**
 * A multiple combobox's chosen options as removable chips, each with its option's icon, in the
 * library's `TagGroup` before the input: the arrow keys move between chips, and the remove button, Delete or Backspace removes one.
 * Removing the last chip while focus is among them moves focus to the input.
 */
export function ComboboxChips({
  label,
  options,
  known,
  isSearchScoped = false,
  size,
  isEditable,
  inputRef,
}: ComboboxChipsProps) {
  const state = useContext(ComboBoxStateContext);
  const strings = useText(commonStrings, fieldStrings);
  const chosen = useChosenOptions(options, known, isSearchScoped);
  const runMarked = useMarkedAction();
  if (!state || chosen.length === 0) return null;
  const onRemove = (removed: Set<Key>) => {
    const input = inputRef.current;
    // The group unmounts with its last chip, leaving React Aria no neighbour to focus.
    const isFocusLeaving =
      chosen.every((option) => removed.has(option.id)) && containsFocus(input?.parentElement);
    runMarked({ change: 'remove' }, () =>
      state.setValue(
        chosen
          .map((option) => option.id)
          .filter((key) => !removed.has(key))
          .map(toCollectionKey),
      ),
    );
    if (isFocusLeaving) input?.focus();
  };
  return (
    <DataSlotNames names={chipSlotNames}>
      <TagGroup
        {...hooks.slot('chips')}
        aria-label={strings.selectedValues(label)}
        size={size}
        items={chosen}
        onRemove={isEditable ? onRemove : undefined}
      >
        {(option) => (
          <Tag id={option.id} textValue={option.label}>
            {option.icon ? (
              <Icon {...toIconProps(option.icon)} className={hooks.slotClass('chip-icon')} />
            ) : null}
            {option.label}
          </Tag>
        )}
      </TagGroup>
    </DataSlotNames>
  );
}
